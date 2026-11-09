import type { GameCommand, GameView } from '@catan/game-engine';

export const DEFAULT_TURN_SECONDS = 60;
export const MAX_TURN_SECONDS = 600;

/**
 * The small surface the game table needs. Both the local engine session and the
 * server-backed session implement it, so the table never knows where commands go.
 */
export interface GameSession {
  readonly view: GameView | null;
  readonly error: string | null;
  readonly lastMessage: string;
  readonly humanId: string | null;
  readonly canRestart?: boolean;
  readonly restartLabel?: string;
  readonly turnDeadline?: number | null;
  send(command: GameCommand): void;
  restart(): void;
}
