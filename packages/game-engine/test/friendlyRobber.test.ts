import { describe, expect, it } from 'vitest';
import {
  applyCommand, chooseBotCommand, createGame, getLegalHints, replayCommands,
  robberCandidates, stateHash, toView, type GameState,
} from '../src';

function makeGame(points = 2, hidden = true, friendlyRobber = true, rulesVersion: 1 | 2 = 2): { state: GameState; hexId: string } {
  const state = createGame({
    gameId: 'friendly-privacy', seed: 'friendly-privacy', config: { friendlyRobber, rulesVersion },
    players: [
      { id: 'p0', name: 'Ada', color: 'red', isBot: true },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 2;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'robber', playerId: 'p0', reason: 'seven' };
  const hex = Object.values(state.board.hexes).find((hex) => hex.terrain !== 'desert')!;
  const vertices = Object.values(state.board.vertices).filter((vertex) => vertex.hexes.includes(hex.id));
  const first = vertices[0]!;
  state.board.buildings[first.id] = { playerId: 'p1', kind: points >= 2 ? 'city' : 'settlement' };
  if (points === 3) {
    const opposite = vertices.find((vertex) => Math.hypot(vertex.x - first.x, vertex.y - first.y) > 1.9)!;
    state.board.buildings[opposite.id] = { playerId: 'p1', kind: 'settlement' };
  }
  state.players[1]!.resources.ore = 1;
  state.bank.ore--;
  state.players[1]!.devCards.push({ id: 'private-card', type: hidden ? 'victoryPoint' : 'knight', boughtOnTurn: 1 });
  return { state, hexId: hex.id };
}

function move(state: GameState, hexId: string): GameState {
  const before = structuredClone(state);
  const command = { type: 'moveRobber', hexId } as const;
  const result = applyCommand(state, 'p0', command);
  if (!result.ok) throw new Error(result.error.message);
  expect(state).toEqual(before);
  const replay = replayCommands(state, [{ commandId: 'robber', playerId: 'p0', command }]);
  expect(replay.error).toBeNull();
  expect(stateHash(replay.state)).toBe(stateHash(result.state));
  return result.state;
}

describe('friendly-robber protection and privacy', () => {
  it.each([1, 2, 3])('uses %i building points independently of a hidden card identity', (points) => {
    const first = makeGame(points, false);
    const second = makeGame(points, true);
    expect(toView(first.state, 'p0')).toEqual(toView(second.state, 'p0'));
    expect(chooseBotCommand(first.state, 'p0')).toEqual(chooseBotCommand(second.state, 'p0'));
    const expected = points <= 2 ? [] : ['p1'];
    expect(robberCandidates(first.state, 'p0', first.hexId)).toEqual(expected);
    expect(robberCandidates(second.state, 'p0', second.hexId)).toEqual(expected);
    const a = move(first.state, first.hexId);
    const b = move(second.state, second.hexId);
    expect(getLegalHints(a, 'p0').stealTargets).toEqual(expected);
    expect(getLegalHints(b, 'p0').stealTargets).toEqual(expected);
    expect(a.phase.kind).toBe(points <= 2 ? 'turn' : 'steal');
    for (const viewer of ['p0', 'p2', null]) expect(toView(a, viewer)).toEqual(toView(b, viewer));
  });

  it('does not change eligibility when score totals are configured to be visible', () => {
    const { state, hexId } = makeGame();
    state.config.hiddenVictoryPoints = false;
    expect(robberCandidates(state, 'p0', hexId)).toEqual([]);
  });

  it('does not protect low-point players when the rule is disabled', () => {
    const { state, hexId } = makeGame(1, true, false);
    expect(robberCandidates(state, 'p0', hexId)).toEqual(['p1']);
    expect(move(state, hexId).phase.kind).toBe('steal');
  });

  it('excludes empty hands, the mover, and invalid hexes and deduplicates victims', () => {
    const { state, hexId } = makeGame(3);
    expect(robberCandidates(state, 'p0', hexId)).toEqual(['p1']);
    expect(robberCandidates(state, 'p1', hexId)).toEqual([]);
    expect(robberCandidates(state, 'p0', 'missing')).toEqual([]);
    state.players[1]!.resources.ore = 0;
    state.bank.ore++;
    expect(robberCandidates(state, 'p0', hexId)).toEqual([]);
  });

  it('includes public award points at the protection boundary', () => {
    const { state, hexId } = makeGame(1, false);
    state.awards.largestArmy = 'p1';
    state.players[1]!.knightsPlayed = 3;
    expect(robberCandidates(state, 'p0', hexId)).toEqual(['p1']);
  });

  it.each([1, undefined] as const)('retains total-point protection in legacy version %s', (version) => {
    const { state, hexId } = makeGame(2, true, true, 1);
    if (version === undefined) delete state.config.rulesVersion;
    expect(robberCandidates(state, 'p0', hexId)).toEqual(['p1']);
    const next = move(state, hexId);
    expect(next.phase).toMatchObject({ kind: 'steal', candidates: ['p1'] });
  });
});
