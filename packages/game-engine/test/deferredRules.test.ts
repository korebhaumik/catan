import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyCommand,
  calculateVictoryPoints,
  createBoard,
  createGame,
  createRng,
  getHexNeighbors,
  nextFloat,
  produceResources,
  toView,
  type GameState,
} from '../src';
import * as rngModule from '../src/rng';

function makeGame(config: Parameters<typeof createGame>[0]['config'] = {}): GameState {
  const state = createGame({
    gameId: 'deferred-audit', seed: 'deferred-audit', config,
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

afterEach(() => vi.restoreAllMocks());

// Each case was first run as an ordinary failing test. Keep the desired behavior
// executable with it.fails while gameplay/privacy/replay decisions are pending.
// A later fix must turn the corresponding case into a normal passing test.
describe('deferred rule decisions', () => {
  it.fails('selects a random card rather than a random resource type when stealing', () => {
    const state = makeGame();
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.id !== state.board.robberHex)!;
    state.phase = { kind: 'steal', playerId: 'p0', hexId: hex.id, candidates: ['p1'], reason: 'seven' };
    state.players[1]!.resources.wood = 9;
    state.players[1]!.resources.ore = 1;
    state.bank.wood -= 9;
    state.bank.ore -= 1;
    let sample = 0;
    for (let value = 1; value < 100_000; value++) {
      sample = nextFloat({ value });
      if (sample >= .5 && sample < .9) {
        state.rng.value = value;
        break;
      }
    }
    expect(sample).toBeGreaterThanOrEqual(.5);
    expect(sample).toBeLessThan(.9);
    const result = applyCommand(state, 'p0', { type: 'steal', targetPlayerId: 'p1' });
    if (!result.ok) throw new Error(result.error.message);
    // A draw in this interval falls among the nine wood cards, not the lone ore.
    expect(result.state.players[0]!.resources.wood).toBe(1);
  });

  it.fails('gives the remaining bank card to the sole player entitled to that resource', () => {
    const state = makeGame();
    for (const hex of Object.values(state.board.hexes)) hex.token = null;
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.terrain === 'forest')!;
    hex.token = 6;
    const vertex = Object.values(state.board.vertices).find((candidate) => candidate.hexes.includes(hex.id))!;
    state.board.buildings[vertex.id] = { playerId: 'p0', kind: 'city' };
    state.players[1]!.resources.wood = 18;
    state.bank.wood = 1;
    const result = produceResources(state, 6);
    expect(result.production.p0!.wood).toBe(1);
    expect(state.bank.wood).toBe(0);
  });

  it.fails('does not change public robber eligibility when an opponent has a hidden VP card', () => {
    const state = makeGame({ friendlyRobber: true });
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.terrain !== 'desert')!;
    const vertices = Object.values(state.board.vertices).filter((vertex) => vertex.hexes.includes(hex.id));
    const first = vertices[0]!;
    const opposite = vertices.find((vertex) => Math.hypot(vertex.x - first.x, vertex.y - first.y) > 1.9)!;
    state.board.buildings[first.id] = { playerId: 'p1', kind: 'settlement' };
    state.board.buildings[opposite.id] = { playerId: 'p1', kind: 'settlement' };
    state.players[1]!.resources.ore = 1;
    state.bank.ore -= 1;
    state.phase = { kind: 'robber', playerId: 'p0', reason: 'seven' };
    const hidden = structuredClone(state);
    hidden.players[1]!.devCards.push({ id: 'secret-vp', type: 'victoryPoint', boughtOnTurn: 0 });
    expect(toView(state, 'p0').players[1]!.publicVictoryPoints).toBe(2);
    expect(toView(hidden, 'p0').players[1]!.publicVictoryPoints).toBe(2);
    const command = { type: 'moveRobber', hexId: hex.id } as const;
    const withoutCard = applyCommand(state, 'p0', command);
    const withCard = applyCommand(hidden, 'p0', command);
    if (!withoutCard.ok || !withCard.ok) throw new Error('Robber move failed');
    expect(withoutCard.state.phase.kind).toBe('turn');
    expect(withCard.state.phase).toEqual(withoutCard.state.phase);
  });

  it.fails('reveals VP totals when hiddenVictoryPoints is explicitly disabled', () => {
    const state = makeGame({ hiddenVictoryPoints: false });
    state.players[1]!.devCards.push({ id: 'visible-vp', type: 'victoryPoint', boughtOnTurn: 0 });
    expect(calculateVictoryPoints(state, 'p1')).toBe(1);
    expect(toView(state, 'p0').players[1]!.publicVictoryPoints).toBe(1);
  });

  it.fails('keeps red number tokens nonadjacent if Classic exhausts all shuffle retries', () => {
    // Fault injection forces the compatibility fallback; no natural failing seed is claimed.
    const shuffle = vi.spyOn(rngModule, 'shuffle').mockImplementation((_rng, values) => [...values]);
    const board = createBoard(createRng('forced-classic-fallback'), 'classic', 4);
    expect(shuffle.mock.calls.length).toBeGreaterThanOrEqual(502);
    const neighbors = getHexNeighbors(board.hexes);
    const adjacentRed: string[] = [];
    for (const hex of Object.values(board.hexes)) {
      if (hex.token !== 6 && hex.token !== 8) continue;
      for (const id of neighbors.get(hex.id) ?? []) {
        const token = board.hexes[id]!.token;
        if (token === 6 || token === 8) adjacentRed.push(`${hex.id}/${id}`);
      }
    }
    expect(adjacentRed).toEqual([]);
  });
});
