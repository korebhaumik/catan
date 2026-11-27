import type { GameCommand, GameView } from '@catan/game-engine';
import type { PauseView } from '@catan/protocol';

/**
 * The small surface the game table needs. Both the local engine session and the
 * server-backed session implement it, so the table never knows where commands go.
 */
export interface GameSession {
  readonly view: GameView | null;
  readonly error: string | null;
  readonly lastMessage: string;
  readonly humanId: string | null;
  /** Watching without a seat: the view carries no hand or legal moves, so hide move controls. */
  readonly spectating?: boolean;
  readonly canRestart?: boolean;
  readonly restartLabel?: string;
  readonly turnDeadline?: number | null;
  readonly pause: PauseView | null;
  send(command: GameCommand): void;
  /** Cast or withdraw a vote for the requested pause state. */
  setPauseVote(paused: boolean, vote: boolean): void;
  restart(): void;
}
