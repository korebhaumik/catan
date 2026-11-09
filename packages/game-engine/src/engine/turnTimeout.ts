import { chooseBotCommand } from '../ai/bot';
import type { GameCommand, GameState, PlayerId } from '../model/types';

/** Complete one mandatory action so an expired turn can advance. */
export function expiredTurnMove(state: GameState): { actorId: PlayerId; command: GameCommand } | null {
  const { phase, turn } = state;
  if (phase.kind === 'setup' || phase.kind === 'gameOver') return null;
  if (phase.kind === 'turn') {
    return { actorId: turn.playerId, command: { type: turn.hasRolled ? 'endTurn' : 'rollDice' } };
  }

  const actorId = phase.kind === 'discard' ? Object.keys(phase.pending)[0] : phase.playerId;
  const command = actorId ? chooseBotCommand(state, actorId) : null;
  return actorId && command ? { actorId, command } : null;
}
