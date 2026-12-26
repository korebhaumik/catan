import {
  applyCommand,
  chooseBotCommand,
  createGame,
  DEFAULT_ROBBER_SECONDS,
  DEFAULT_ROLL_SECONDS,
  DEFAULT_TABLE_SIZE,
  expiredTurnMove,
  MAX_OPEN_TRADES,
  nextBotActor,
  nextTurnClock,
  PORTRAIT_COLORS,
  supportsBoardMap,
  TABLE_SIZES,
  toView,
  type GameCommand,
  type GameEvent,
  type GameState,
  type GameView,
  type PlayerColor,
  type PlayerId,
  type TableSize,
  type TurnClock,
} from '@catan/game-engine';
import type { PauseView } from '@catan/protocol';
import type { GameSession } from './session';
import { DEFAULT_LOCAL_TURN_SECONDS, readVoyageOptions, type VoyageOptions } from './voyageOptions';

export const DEFAULT_BOT_NAMES = ['Ada', 'Boris', 'Cleo', 'Dara', 'Eli'];
const COLORS: readonly PlayerColor[] = PORTRAIT_COLORS;
const BOT_TRADE_WINDOW_MS = 15_000;

type LocalSetup = Partial<VoyageOptions> & {
  playerCount?: TableSize;
  color?: PlayerColor;
  botNames?: string[];
};

export function localSetup(params: URLSearchParams): LocalSetup | null {
  const requested = params.get('color');
  const color = requested === 'white' || requested === 'brown' ? requested : COLORS.find((entry) => entry === requested);
  const requestedCount = params.get('players');
  const playerCount = requestedCount === null ? DEFAULT_TABLE_SIZE : TABLE_SIZES.find((count) => String(count) === requestedCount);
  const options = readVoyageOptions(params);
  if (params.has('map') && (!options.mapId || !playerCount || !supportsBoardMap(options.mapId, playerCount))) return null;
  return {
    ...options,
    playerCount: playerCount ?? DEFAULT_TABLE_SIZE,
    color,
    botNames: DEFAULT_BOT_NAMES.map((fallback, index) => params.get(`bot${index + 1}`)?.trim().slice(0, 18) || fallback),
  };
}

export class LocalGameSession implements GameSession {
  // Each update replaces the whole view, so skip deep proxies over the board and log.
  view = $state.raw<GameView | null>(null);
  error = $state<string | null>(null);
  lastMessage = $state<string>('');
  readonly canRestart = true;
  readonly restartLabel = 'Play another game';

  readonly humanId = 'human';
  private state: GameState;
  private startedAt = Date.now();
  private botTimer: ReturnType<typeof setTimeout> | undefined;
  private turnTimer: ReturnType<typeof setTimeout> | undefined;
  private clock = $state.raw<TurnClock | null>(null);
  private pausedAt = $state<number | null>(null);
  private botTradeTurn = 0;
  private botTradeUntil = 0;
  private humanName: string;

  constructor(humanName: string, private readonly setup: LocalSetup = {}) {
    this.humanName = humanName;
    this.state = this.createState(humanName);
    this.refresh();
    this.schedule();
  }

  get human() {
    return this.view?.players.find((player) => player.id === this.humanId) ?? null;
  }

  private get deadline(): number | null {
    return this.clock?.deadline ?? null;
  }

  get turnDeadline(): number | null {
    return this.pausedAt === null ? this.deadline : null;
  }

  get pause(): PauseView | null {
    if (this.pausedAt === null) return null;
    return {
      paused: true,
      remainingTurnMs: this.deadline === null ? null : Math.max(0, this.deadline - this.pausedAt),
    };
  }

  setPauseVote(paused: boolean, vote: boolean): void {
    if (!vote || this.state.phase.kind === 'gameOver' || paused === (this.pausedAt !== null)) return;
    this.error = null;
    const now = Date.now();
    if (this.pausedAt === null) {
      this.pausedAt = now;
      this.clearTimers();
    } else {
      const elapsed = now - this.pausedAt;
      if (this.clock && this.clock.deadline !== null) this.clock = { ...this.clock, deadline: this.clock.deadline + elapsed };
      if (this.botTradeUntil) this.botTradeUntil += elapsed;
      this.pausedAt = null;
      this.schedule();
    }
  }

  send(command: GameCommand): void {
    if (this.pausedAt !== null) {
      this.error = 'The game is paused.';
      return;
    }
    if (this.view?.phase.kind === 'gameOver') return;
    if (this.turnDeadline !== null && Date.now() >= this.turnDeadline) {
      this.advanceExpiredStep();
      return;
    }
    this.apply(this.humanId, command);
  }

  dispose(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    clearTimeout(this.botTimer);
    clearTimeout(this.turnTimer);
  }

  restart(humanName = this.humanName): void {
    this.dispose();
    this.botTradeTurn = 0;
    this.clock = null;
    this.pausedAt = null;
    this.botTradeUntil = 0;
    this.humanName = humanName;
    this.startedAt = Date.now();
    this.state = this.createState(humanName);
    this.error = null;
    this.lastMessage = '';
    this.refresh();
    this.schedule();
  }

  private createState(humanName: string): GameState {
    const color = this.setup.color ?? 'red';
    const botColors = COLORS.filter((entry) => entry !== color).slice(0, (this.setup.playerCount ?? DEFAULT_TABLE_SIZE) - 1);
    const instance = `${Date.now()}-${Math.random()}`;
    return createGame({
      seed: this.setup.seed || instance,
      gameId: `game-${instance}`,
      config: {
        ...this.setup.rules,
        ...(this.setup.mapId ? { mapId: this.setup.mapId } : {}),
        allowOffersToActiveBot: true,
        closeDeclinedTrades: true,
        maxOpenTrades: MAX_OPEN_TRADES,
        anyCardTrades: true,
      },
      players: [
        { id: this.humanId, name: humanName, color },
        ...botColors.map((color, index) => ({
          id: `bot-${index}`,
          name: this.setup.botNames?.[index] ?? DEFAULT_BOT_NAMES[index],
          color,
          isBot: true,
        })),
      ],
    });
  }

  private refresh(): void {
    const view = toView(this.state, this.humanId);
    if (view.phase.kind === 'gameOver') view.matchDurationMs = Math.max(0, Date.now() - this.startedAt);
    this.view = view;
    const latest = this.view.log.at(-1);
    if (latest) this.lastMessage = latest.message;
  }

  private apply(actorId: PlayerId, command: GameCommand): void {
    const result = applyCommand(this.state, actorId, command);
    if (!result.ok) {
      this.error = `${result.error.code}: ${result.error.message}`;
      return;
    }
    this.error = null;
    this.state = result.state;
    this.refresh();
    this.schedule(result.events);
  }

  private schedule(events: readonly GameEvent[] = []): void {
    this.clearTimers();
    if (this.pausedAt !== null) return;
    const { phase, turnNumber, turn } = this.state;
    const now = Date.now();
    this.clock = nextTurnClock(this.clock, this.state, {
      rollSeconds: this.setup.rollSeconds ?? DEFAULT_ROLL_SECONDS,
      robberSeconds: this.setup.robberSeconds ?? DEFAULT_ROBBER_SECONDS,
      turnSeconds: this.setup.turnSeconds ?? DEFAULT_LOCAL_TURN_SECONDS,
    }, now, events);
    if (phase.kind === 'gameOver') return;
    if (turnNumber !== this.botTradeTurn) {
      this.botTradeTurn = turnNumber;
      this.botTradeUntil = 0;
    }
    if (this.turnDeadline !== null) {
      const remaining = this.turnDeadline - now;
      this.turnTimer = setTimeout(() => this.advanceExpiredStep(), Math.max(0, remaining));
      if (remaining <= 0) return;
    }

    const actor = nextBotActor(this.state);
    if (!actor) return;
    if (phase.kind === 'turn' && actor === turn.playerId && turn.hasRolled && !this.botTradeUntil) {
      this.botTradeUntil = now + BOT_TRADE_WINDOW_MS;
    }
    const delay = phase.kind === 'turn' ? 750 : 420;
    this.botTimer = setTimeout(() => this.playBot(actor), delay);
  }

  private playBot(actor: PlayerId): void {
    if (this.pausedAt !== null) return;
    const now = Date.now();
    if (this.turnDeadline !== null && now >= this.turnDeadline) {
      this.advanceExpiredStep();
      return;
    }
    const command = chooseBotCommand(this.state, actor);
    if (!command) {
      this.error = 'A bot could not find a legal move.';
      return;
    }
    if (command.type === 'endTurn' && now < this.botTradeUntil) {
      this.botTimer = setTimeout(() => this.playBot(actor), this.botTradeUntil - now);
      return;
    }
    this.apply(actor, command);
  }

  private advanceExpiredStep(): void {
    if (this.turnDeadline === null) return;
    if (Date.now() < this.turnDeadline) {
      this.schedule();
      return;
    }
    const move = expiredTurnMove(this.state);
    if (move) this.apply(move.actorId, move.command);
  }
}
