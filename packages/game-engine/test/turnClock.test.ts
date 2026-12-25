import { describe, expect, it } from 'vitest';
import { nextTurnClock, timedStep, type GameEvent, type GameEventType, type Phase, type TurnClock } from '../src';

const timers = { rollSeconds: 15, robberSeconds: 20, turnSeconds: 60 };
const turn = (hasRolled: boolean): Phase => ({ kind: 'turn', playerId: 'p0', hasRolled, devCardPlayed: false, freeRoads: 0 });
const discard: Phase = { kind: 'discard', pending: { p1: 4 } };
const robber: Phase = { kind: 'robber', playerId: 'p0', reason: 'seven' };
const steal: Phase = { kind: 'steal', playerId: 'p0', candidates: ['p1'] } as unknown as Phase;
const event = (type: GameEventType): GameEvent => ({ seq: 1, type, message: '' });

function run(steps: [phase: Phase, now: number, events?: GameEvent[]][], turnNumber = 1): TurnClock | null {
  return steps.reduce<TurnClock | null>((clock, [phase, now, events]) =>
    nextTurnClock(clock, { phase, turnNumber }, timers, now, events), null);
}

describe('turn clock', () => {
  it('maps phases to their timed step', () => {
    expect([turn(false), turn(true), discard, robber, steal].map(timedStep)).toEqual(['roll', 'turn', 'discard', 'robber', 'robber']);
    expect(timedStep({ kind: 'gameOver', winnerId: 'p0' })).toBeNull();
  });

  it('gives the roll and the turn separate windows', () => {
    expect(run([[turn(false), 0]])?.deadline).toBe(15_000);
    expect(run([[turn(false), 0], [turn(true), 4_000]])).toMatchObject({ step: 'turn', deadline: 64_000 });
  });

  it('times discards, then the robber and theft together, before the turn', () => {
    const start: [Phase, number][] = [[turn(false), 0], [discard, 1_000]];
    expect(run(start)?.deadline).toBe(21_000);
    expect(run([...start, [robber, 9_000]])?.deadline).toBe(29_000);
    expect(run([...start, [robber, 9_000], [steal, 12_000]])?.deadline).toBe(29_000);
    expect(run([...start, [robber, 9_000], [turn(true), 15_000]])?.deadline).toBe(75_000);
  });

  it.each([[false, 15_000], [true, 60_000]] as const)('holds the clock during a knight (rolled: %s)', (rolled, window) => {
    const knight: [Phase, number][] = [[turn(rolled), 0], [robber, 5_000]];
    expect(run(knight)?.deadline).toBe(25_000);
    expect(run([...knight, [turn(rolled), 12_000]])?.deadline).toBe(12_000 + window - 5_000);
  });

  it('adds ten seconds per completed trade only', () => {
    expect(run([[turn(true), 0], [turn(true), 100, [event('tradeCompleted')]]])?.deadline).toBe(70_000);
    expect(run([[turn(true), 0], [turn(true), 100, [event('maritimeTrade')]], [turn(true), 200, [event('tradeCompleted')]]])?.deadline).toBe(80_000);
    expect(run([[turn(true), 0], [turn(true), 100, [event('tradeOffered'), event('tradeAccepted')]]])?.deadline).toBe(60_000);
  });

  it('starts over for the next turn and stays off when the turn limit is zero', () => {
    const previous = run([[turn(false), 0], [robber, 5_000]]);
    expect(nextTurnClock(previous, { phase: turn(false), turnNumber: 2 }, timers, 8_000))
      .toEqual({ turnNumber: 2, step: 'roll', deadline: 23_000, heldMs: {} });
    expect(nextTurnClock(null, { phase: turn(false), turnNumber: 1 }, { ...timers, turnSeconds: 0 }, 0)).toBeNull();
  });
});
