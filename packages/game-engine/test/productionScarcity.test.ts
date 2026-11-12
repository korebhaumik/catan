import { describe, expect, it } from 'vitest';
import {
  applyCommand, createGame, emptyResources, nextInt, replayCommands, RESOURCES,
  stateHash, type GameState,
} from '../src';

function producingGame(supply: number, rulesVersion: 1 | 2 = 2): GameState {
  const state = createGame({
    gameId: 'scarcity-version', seed: 'scarcity-version', config: { rulesVersion },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: false, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  for (const hex of Object.values(state.board.hexes)) hex.token = null;
  const hex = Object.values(state.board.hexes).find((hex) => hex.terrain === 'forest')!;
  hex.token = 6;
  const vertex = Object.values(state.board.vertices).find((vertex) => vertex.hexes.includes(hex.id))!;
  state.board.buildings[vertex.id] = { playerId: 'p0', kind: 'city' };
  state.bank.wood = supply;
  state.players[2]!.resources.wood = 19 - supply;
  for (let value = 1; value < 100_000; value++) {
    const rng = { value };
    if (nextInt(rng, 6) + 1 === 3 && nextInt(rng, 6) + 1 === 3) {
      state.rng.value = value;
      return state;
    }
  }
  throw new Error('Cannot force production');
}

function roll(state: GameState): GameState {
  const before = structuredClone(state);
  const command = { type: 'rollDice' } as const;
  const result = applyCommand(state, 'p0', command);
  if (!result.ok) throw new Error(result.error.message);
  expect(state).toEqual(before);
  const event = result.events.find((event) => event.type === 'resourcesProduced')!;
  for (const player of state.players) {
    const actual = { ...emptyResources() };
    const after = result.state.players.find((candidate) => candidate.id === player.id)!;
    for (const resource of RESOURCES) actual[resource] = after.resources[resource] - player.resources[resource];
    expect((event.data?.production as Record<string, unknown>)[player.id]).toEqual(actual);
  }
  if (state.config.bankScarcity) for (const resource of RESOURCES) {
    expect(result.state.bank[resource] + result.state.players.reduce((sum, player) => sum + player.resources[resource], 0)).toBe(19);
    expect(result.state.bank[resource]).toBeGreaterThanOrEqual(0);
  }
  const replay = replayCommands(state, [{ commandId: 'roll', playerId: 'p0', command }]);
  expect(replay.error).toBeNull();
  expect(stateHash(replay.state)).toBe(stateHash(result.state));
  return result.state;
}

describe('versioned production shortages', () => {
  it.each([0, 1, 2, 5])('pays a sole city up to the available %i wood cards', (supply) => {
    const state = producingGame(supply);
    const next = roll(state);
    expect(next.players[0]!.resources.wood).toBe(Math.min(2, supply));
    expect(next.bank.wood).toBe(Math.max(0, supply - 2));
    expect(next.log.at(-1)?.data?.blockedResources).toEqual(supply < 2 ? ['wood'] : []);
  });

  it('counts multiple producing buildings owned by one player as a sole recipient', () => {
    const state = producingGame(2);
    const hex = Object.values(state.board.hexes).find((hex) => hex.token === 6)!;
    const [cityId] = Object.keys(state.board.buildings);
    const city = state.board.vertices[cityId!]!;
    const opposite = Object.values(state.board.vertices).find((vertex) =>
      vertex.hexes.includes(hex.id) && Math.hypot(vertex.x - city.x, vertex.y - city.y) > 1.9)!;
    state.board.buildings[opposite.id] = { playerId: 'p0', kind: 'settlement' };
    const next = roll(state);
    expect(next.players[0]!.resources.wood).toBe(2);
    expect(next.bank.wood).toBe(0);
    expect(next.log.at(-1)?.data?.blockedResources).toEqual(['wood']);
  });

  it('blocks a contested resource without blocking independent resource payouts', () => {
    const state = producingGame(2);
    const hex = Object.values(state.board.hexes).find((hex) => hex.token === 6)!;
    const vertex = Object.values(state.board.vertices).find((vertex) => vertex.hexes.includes(hex.id) && !state.board.buildings[vertex.id])!;
    state.board.buildings[vertex.id] = { playerId: 'p1', kind: 'settlement' };
    const ore = Object.values(state.board.hexes).find((hex) => hex.terrain === 'mountain')!;
    ore.token = 6;
    const other = Object.values(state.board.vertices).find((vertex) => vertex.hexes.includes(ore.id) && !state.board.buildings[vertex.id])!;
    state.board.buildings[other.id] = { playerId: 'p1', kind: 'settlement' };
    const next = roll(state);
    expect(next.players[0]!.resources.wood).toBe(0);
    expect(next.players[1]!.resources.wood).toBe(0);
    expect(next.players[1]!.resources.ore).toBeGreaterThanOrEqual(1);
    expect(next.bank.wood).toBe(2);
  });

  it.each([1, undefined] as const)('keeps all-or-none production for legacy version %s', (version) => {
    const state = producingGame(1, 1);
    if (version === undefined) delete state.config.rulesVersion;
    const next = roll(state);
    expect(next.players[0]!.resources.wood).toBe(0);
    expect(next.bank.wood).toBe(1);
  });

  it('keeps unrestricted production when bank scarcity is disabled', () => {
    const state = producingGame(0);
    state.config.bankScarcity = false;
    expect(roll(state).players[0]!.resources.wood).toBe(2);
  });
});
