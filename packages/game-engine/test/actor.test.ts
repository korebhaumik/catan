import { describe, expect, it } from 'vitest';
import { createGame, emptyResources, nextBotActor, type GameState, type Phase } from '../src';

function makeGame(): GameState {
  return createGame({
    gameId: 'actor-test', seed: 'actor-test',
    players: [
      { id: 'human', name: 'Human', color: 'red' },
      { id: 'bot1', name: 'Bot 1', color: 'blue', isBot: true },
      { id: 'bot2', name: 'Bot 2', color: 'green', isBot: true },
    ],
  });
}

describe('shared bot actor selection', () => {
  const phases: Array<{ phase: Phase; expected: string | null }> = [
    { phase: { kind: 'setup', round: 1, seatIndex: 0, step: 'settlement', lastSettlement: null }, expected: null },
    { phase: { kind: 'setup', round: 2, seatIndex: 2, step: 'road', lastSettlement: 'v0' }, expected: 'bot2' },
    { phase: { kind: 'discard', pending: { human: 4, bot2: 5 } }, expected: 'bot2' },
    { phase: { kind: 'discard', pending: { human: 4 } }, expected: null },
    { phase: { kind: 'robber', playerId: 'bot1', reason: 'seven' }, expected: 'bot1' },
    { phase: { kind: 'steal', playerId: 'human', reason: 'knight', hexId: 'h:0,0', candidates: ['bot1'] }, expected: null },
    { phase: { kind: 'turn', playerId: 'bot2', hasRolled: true, devCardPlayed: false, freeRoads: 0 }, expected: 'bot2' },
    { phase: { kind: 'gameOver', winnerId: 'bot1' }, expected: null },
  ];

  it.each(phases)('selects $expected for $phase.kind without mutating state', ({ phase, expected }) => {
    const state = makeGame();
    state.phase = phase;
    const before = structuredClone(state);
    expect(nextBotActor(state)).toBe(expected);
    expect(state).toEqual(before);
  });

  it('answers an active human offer once per bot in seat order', () => {
    const state = makeGame();
    state.phase = { kind: 'turn', ...state.turn };
    state.trades = [{ id: 'offer', proposer: 'human', offer: emptyResources(), request: emptyResources(), responses: {} }];
    expect(nextBotActor(state)).toBe('bot1');
    state.trades[0]!.responses.bot1 = 'declined';
    expect(nextBotActor(state)).toBe('bot2');
    state.trades[0]!.responses.bot2 = 'declined';
    expect(nextBotActor(state)).toBeNull();
  });

  it('routes an off-turn human offer only to the active bot', () => {
    const state = makeGame();
    state.turn.playerId = 'bot2';
    state.phase = { kind: 'turn', ...state.turn };
    state.trades = [{ id: 'offer', proposer: 'human', offer: emptyResources(), request: emptyResources(), responses: {} }];
    expect(nextBotActor(state)).toBe('bot2');
  });
});
