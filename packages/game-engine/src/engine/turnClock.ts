import type { GameEvent, GameState, Phase } from '../model/types';

/** Parts of a turn that each run on their own clock. */
export type TimedStep = 'roll' | 'discard' | 'robber' | 'turn';

export interface TurnTimers {
  rollSeconds: number;
  /** Time to move the robber and pick a victim. Discards get a separate window of the same length. */
  robberSeconds: number;
  /** Time to trade and build after the roll. Zero leaves the whole game untimed. */
  turnSeconds: number;
}

export interface TurnClock {
  turnNumber: number;
  step: TimedStep;
  /** Null once an expired step could not be completed, so the table stays playable. */
  deadline: number | null;
  /** Time left on steps a knight interrupted, in milliseconds. */
  heldMs: Partial<Record<TimedStep, number>>;
}

export const DEFAULT_ROLL_SECONDS = 15;
export const DEFAULT_ROBBER_SECONDS = 20;
export const TRADE_BONUS_SECONDS = 10;

export function timedStep(phase: Phase): TimedStep | null {
  switch (phase.kind) {
    case 'turn': return phase.hasRolled ? 'turn' : 'roll';
    case 'discard': return 'discard';
    case 'robber':
    case 'steal': return 'robber';
    case 'setup':
    case 'gameOver': return null;
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

/**
 * The clock after a state change at `now`. A new step starts its own window, an interrupted roll
 * or turn step resumes with the time it had left, and every completed trade adds a bonus.
 */
export function nextTurnClock(
  clock: TurnClock | null,
  state: Pick<GameState, 'phase' | 'turnNumber'>,
  timers: TurnTimers,
  now: number,
  events: readonly GameEvent[] = [],
): TurnClock | null {
  const step = timedStep(state.phase);
  if (!step || timers.turnSeconds === 0) return null;
  const { turnNumber } = state;
  const current = clock?.turnNumber === turnNumber ? clock : null;

  if (current?.step === step) {
    const trades = events.filter(({ type }) => type === 'tradeCompleted' || type === 'maritimeTrade').length;
    if (!trades || current.deadline === null) return current;
    return { ...current, deadline: current.deadline + trades * TRADE_BONUS_SECONDS * 1000 };
  }

  const heldMs = { ...current?.heldMs };
  if (current && current.deadline !== null && (current.step === 'roll' || current.step === 'turn')) {
    heldMs[current.step] = Math.max(0, current.deadline - now);
  }
  const seconds = step === 'roll' ? timers.rollSeconds : step === 'turn' ? timers.turnSeconds : timers.robberSeconds;
  return { turnNumber, step, deadline: now + (heldMs[step] ?? seconds * 1000), heldMs };
}
