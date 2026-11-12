import { describe, expect, it } from 'vitest';
import {
  calculatePublicVictoryPoints, calculateVictoryPoints, createGame, createReplayGame,
  stateHash, toView, type GameState,
} from '../src';

function makeGame(hiddenVictoryPoints: boolean, rulesVersion: 1 | 2 = 2): GameState {
  const state = createGame({
    gameId: 'vp-visibility', seed: 'vp-visibility', config: { hiddenVictoryPoints, rulesVersion },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  const vertices = Object.keys(state.board.vertices);
  state.board.buildings[vertices[0]!] = { playerId: 'p1', kind: 'city' };
  state.players[1]!.resources.ore = 1;
  state.bank.ore--;
  state.players[1]!.devCards.push({ id: 'secret-vp', type: 'victoryPoint', boughtOnTurn: 1 });
  state.players[1]!.devCards.push({ id: 'secret-knight', type: 'knight', boughtOnTurn: 1 });
  state.log.push({ seq: 1, type: 'devCardBought', playerId: 'p1', message: 'Boris bought a development card', data: { type: 'victoryPoint' }, privateTo: ['p1'] });
  state.seq = 1;
  return state;
}

describe('victory-point number visibility', () => {
  it.each([true, false])('honors hiddenVictoryPoints=%s for owners, opponents, and spectators in each phase', (hidden) => {
    const state = makeGame(hidden);
    const before = structuredClone(state);
    expect(calculateVictoryPoints(state, 'p1')).toBe(3);
    expect(calculatePublicVictoryPoints(state, 'p1')).toBe(2);
    for (const phase of [
      state.phase,
      { kind: 'turn', ...state.turn },
      { kind: 'discard', pending: { p0: 4 } },
      { kind: 'robber', playerId: 'p0', reason: 'seven' },
      { kind: 'steal', playerId: 'p0', hexId: state.board.robberHex, candidates: ['p1'], reason: 'seven' },
      { kind: 'gameOver', winnerId: 'p1' },
    ] satisfies GameState['phase'][]) {
      const scenario = structuredClone(state);
      scenario.phase = phase;
      if (phase.kind === 'gameOver') scenario.winnerId = 'p1';
      for (const viewer of ['p0', 'p1', 'p2', null]) {
        const view = toView(scenario, viewer);
        expect(view.players[1]!.publicVictoryPoints).toBe(hidden ? 2 : 3);
        if (viewer === 'p1') {
          expect(view.me!.totalVictoryPoints).toBe(3);
          expect(view.me!.devCards.map((card) => card.id)).toEqual(['secret-vp', 'secret-knight']);
          expect(view.log[0]!.data?.type).toBe('victoryPoint');
        } else {
          const serialized = JSON.stringify(view);
          expect(serialized).not.toContain('secret-vp');
          expect(serialized).not.toContain('secret-knight');
          expect(view.log[0]!.data).toBeUndefined();
          expect(view.players[1]!.devCardCount).toBe(2);
          expect(view.players[1]!.resourceCount).toBe(1);
        }
        if (viewer === null) expect(view.me).toBeNull();
      }
    }
    expect(state).toEqual(before);
  });

  it.each([1, undefined] as const)('preserves hidden legacy views when the old flag was false, version %s', (version) => {
    const state = makeGame(false, 1);
    if (version === undefined) delete state.config.rulesVersion;
    for (const viewer of ['p0', 'p1', null]) expect(toView(state, viewer).players[1]!.publicVictoryPoints).toBe(2);
    expect(toView(state, 'p1').me!.totalVictoryPoints).toBe(3);
    const options = { gameId: state.gameId, seed: state.seed, config: state.config,
      players: state.players.map(({ id, name, color }) => ({ id, name, color })) };
    const initial = createReplayGame(options);
    expect(initial.config.rulesVersion).toBe(version);
    expect(stateHash(createReplayGame(options))).toBe(stateHash(initial));
  });
});
