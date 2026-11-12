import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, getLegalHints, nextInt, type GameState } from '../src';

function makeGame(discardLimit = 7): GameState {
  const state = createGame({
    gameId: 'phase-audit', seed: 'phase-audit', config: { discardLimit },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 2;
  state.turn = { playerId: 'p0', hasRolled: false, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

function forceDice(state: GameState, a: number, b: number): void {
  for (let value = 1; value < 100_000; value++) {
    const rng = { value };
    if (nextInt(rng, 6) + 1 === a && nextInt(rng, 6) + 1 === b) {
      state.rng.value = value;
      return;
    }
  }
  throw new Error('Cannot force dice');
}

describe('mandatory phase boundaries', () => {
  it.each([5, 6, 7, 8, 9, 10, 11, 12])('discards floor(half) only above a %i-card limit and waits for every player', (limit) => {
    const state = makeGame(limit);
    state.players[0]!.resources.wood = limit;
    state.bank.wood -= limit;
    state.players[1]!.resources.brick = limit + 1;
    state.bank.brick -= limit + 1;
    state.players[2]!.resources.ore = limit + 2;
    state.bank.ore -= limit + 2;
    forceDice(state, 3, 4);
    const rolled = applyCommand(state, 'p0', { type: 'rollDice' });
    if (!rolled.ok) throw new Error(rolled.error.message);
    const first = Math.floor((limit + 1) / 2);
    const second = Math.floor((limit + 2) / 2);
    expect(rolled.state.phase).toEqual({ kind: 'discard', pending: { p1: first, p2: second } });
    expect(getLegalHints(rolled.state, 'p0').discardAmount).toBeNull();
    expect(getLegalHints(rolled.state, 'p1').discardAmount).toBe(first);
    expect(applyCommand(rolled.state, 'p0', { type: 'endTurn' }).ok).toBe(false);
    expect(applyCommand(rolled.state, 'p1', { type: 'discard', resources: { brick: first - 1 } }).ok).toBe(false);
    const discarded = applyCommand(rolled.state, 'p1', { type: 'discard', resources: { brick: first } });
    if (!discarded.ok) throw new Error(discarded.error.message);
    expect(discarded.state.phase).toEqual({ kind: 'discard', pending: { p2: second } });
    expect(applyCommand(discarded.state, 'p1', { type: 'discard', resources: { brick: first } }).ok).toBe(false);
    const all = applyCommand(discarded.state, 'p2', { type: 'discard', resources: { ore: second } });
    if (!all.ok) throw new Error(all.error.message);
    expect(all.state.phase).toEqual({ kind: 'robber', playerId: 'p0', reason: 'seven' });
    const hexId = getLegalHints(all.state, 'p0').robberHexes[0]!;
    const moved = applyCommand(all.state, 'p0', { type: 'moveRobber', hexId });
    if (!moved.ok) throw new Error(moved.error.message);
    expect(moved.state.phase).toEqual({ kind: 'turn', ...moved.state.turn });
    expect(moved.state.turn.hasRolled).toBe(true);
    expect(moved.state.players[0]!.resources.wood).toBe(limit);
    expect(moved.state.bank.brick + moved.state.players[1]!.resources.brick).toBe(19);
    expect(moved.state.bank.ore + moved.state.players[2]!.resources.ore).toBe(19);
  });

  it('plays a pre-roll knight without discarding, returns through steal, and still requires a roll', () => {
    const state = makeGame();
    state.players[0]!.resources.wood = 8;
    state.bank.wood -= 8;
    state.players[0]!.devCards.push({ id: 'knight', type: 'knight', boughtOnTurn: 1 });
    state.players[1]!.resources.ore = 1;
    state.bank.ore -= 1;
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.id !== state.board.robberHex)!;
    const vertex = Object.values(state.board.vertices).find((candidate) => candidate.hexes.includes(hex.id))!;
    state.board.buildings[vertex.id] = { playerId: 'p1', kind: 'settlement' };
    const played = applyCommand(state, 'p0', { type: 'playKnight' });
    if (!played.ok) throw new Error(played.error.message);
    expect(played.state.phase).toEqual({ kind: 'robber', playerId: 'p0', reason: 'knight' });
    const moved = applyCommand(played.state, 'p0', { type: 'moveRobber', hexId: hex.id });
    if (!moved.ok) throw new Error(moved.error.message);
    expect(moved.state.phase.kind).toBe('steal');
    expect(applyCommand(moved.state, 'p1', { type: 'steal', targetPlayerId: 'p0' }).ok).toBe(false);
    const stolen = applyCommand(moved.state, 'p0', { type: 'steal', targetPlayerId: 'p1' });
    if (!stolen.ok) throw new Error(stolen.error.message);
    expect(stolen.state.phase).toEqual({ kind: 'turn', ...stolen.state.turn });
    expect(stolen.state.turn).toMatchObject({ hasRolled: false, devCardPlayed: true });
    expect(stolen.state.players[0]!.resources).toMatchObject({ wood: 8, ore: 1 });
    expect(applyCommand(stolen.state, 'p0', { type: 'endTurn' }).ok).toBe(false);
    expect(applyCommand(stolen.state, 'p0', { type: 'playKnight' })).toMatchObject({ ok: false, error: { code: 'CARD_NOT_PLAYABLE' } });
    const ready = structuredClone(stolen.state);
    forceDice(ready, 3, 3);
    const rolled = applyCommand(ready, 'p0', { type: 'rollDice' });
    if (!rolled.ok) throw new Error(rolled.error.message);
    expect(rolled.state.phase).toEqual({ kind: 'turn', ...rolled.state.turn });
    expect(rolled.state.turn).toMatchObject({ hasRolled: true, devCardPlayed: true });
  });

  it('rolls back a development card and both turn flags when the bank cannot fulfill its effect', () => {
    const state = makeGame();
    state.players[0]!.devCards.push({ id: 'plenty', type: 'yearOfPlenty', boughtOnTurn: 1 });
    state.players[1]!.resources.ore = 18;
    state.bank.ore = 1;
    const before = structuredClone(state);
    expect(applyCommand(state, 'p0', { type: 'playYearOfPlenty', resources: ['ore', 'ore'] })).toMatchObject({
      ok: false, error: { code: 'BANK_EMPTY' },
    });
    expect(state).toEqual(before);
    const valid = applyCommand(state, 'p0', { type: 'playYearOfPlenty', resources: ['ore', 'wood'] });
    if (!valid.ok) throw new Error(valid.error.message);
    expect(valid.state.players[0]!.devCards).toHaveLength(0);
    expect(valid.state.phase).toEqual({ kind: 'turn', ...valid.state.turn });
    expect(valid.state.turn).toMatchObject({ hasRolled: false, devCardPlayed: true });
  });
});
