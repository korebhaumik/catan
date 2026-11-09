import {
  applyCommand,
  chooseBotCommand,
  createGame,
  isTradeResponder,
  toView,
  type GameCommand,
  type GameState,
  type GameView,
  type PlayerColor,
  type PlayerId,
} from '@catan/game-engine';
import { DEFAULT_TURN_SECONDS, MAX_TURN_SECONDS, type GameSession } from './session';

const BOT_NAMES = ['Ada', 'Boris', 'Cleo'];
const COLORS: PlayerColor[] = ['red', 'blue', 'white', 'orange'];
const BOT_TRADE_WINDOW_MS = 15_000;

type LocalSetup = {
  playerCount?: 3 | 4;
  color?: PlayerColor;
  botNames?: string[];
  seed?: string;
  turnSeconds?: number;
};

export function localSetup(params: URLSearchParams): LocalSetup {
  const color = COLORS.find((entry) => entry === params.get('color'));
  const seconds = Number(params.get('turnSeconds')?.trim() || DEFAULT_TURN_SECONDS);
  const validTime = Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_TURN_SECONDS;
  return {
    playerCount: params.get('players') === '3' ? 3 : 4,
    color,
    botNames: BOT_NAMES.map((fallback, index) => params.get(`bot${index + 1}`)?.trim().slice(0, 18) || fallback),
    seed: params.get('seed')?.trim().slice(0, 48) || undefined,
    turnSeconds: validTime ? seconds : DEFAULT_TURN_SECONDS,
  };
}

export class LocalGameSession implements GameSession {
  view = $state<GameView | null>(null);
  error = $state<string | null>(null);
  lastMessage = $state<string>('');
  turnDeadline = $state<number | null>(null);
  readonly canRestart = true;
  readonly restartLabel = 'Play another game';

  readonly humanId = 'human';
  private state: GameState;
  private botTimer: ReturnType<typeof setTimeout> | undefined;
  private turnTimer: ReturnType<typeof setTimeout> | undefined;
  private scheduledTurn = 0;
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

  send(command: GameCommand): void {
    if (this.view?.phase.kind === 'gameOver') return;
    if (this.turnDeadline !== null && Date.now() >= this.turnDeadline) {
      this.advanceExpiredTurn();
      return;
    }
    this.apply(this.humanId, command);
  }

  dispose(): void {
    clearTimeout(this.botTimer);
    clearTimeout(this.turnTimer);
  }

  restart(humanName = this.humanName): void {
    this.dispose();
    this.scheduledTurn = 0;
    this.turnDeadline = null;
    this.botTradeUntil = 0;
    this.humanName = humanName;
    this.state = this.createState(humanName);
    this.error = null;
    this.lastMessage = '';
    this.refresh();
    this.schedule();
  }

  private createState(humanName: string): GameState {
    const color = this.setup.color ?? 'red';
    const botColors = COLORS.filter((entry) => entry !== color).slice(0, (this.setup.playerCount ?? 4) - 1);
    const instance = `${Date.now()}-${Math.random()}`;
    return createGame({
      seed: this.setup.seed ?? instance,
      gameId: `game-${instance}`,
      config: { allowOffersToActiveBot: true, closeDeclinedTrades: true },
      players: [
        { id: this.humanId, name: humanName, color },
        ...botColors.map((color, index) => ({
          id: `bot-${index}`,
          name: this.setup.botNames?.[index] ?? BOT_NAMES[index],
          color,
          isBot: true,
        })),
      ],
    });
  }

  private refresh(): void {
    this.view = toView(this.state, this.humanId);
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
    this.schedule();
  }

  private nextBotActor(): PlayerId | null {
    const phase = this.state.phase;
    if (phase.kind === 'gameOver') return null;

    if (phase.kind === 'setup') {
      const player = this.state.players[phase.seatIndex];
      return player?.isBot ? player.id : null;
    }

    if (phase.kind === 'discard') {
      const pendingBot = this.state.players.find(
        (player) => player.isBot && phase.pending[player.id] !== undefined,
      );
      return pendingBot?.id ?? null;
    }

    if (phase.kind === 'robber' || phase.kind === 'steal') {
      const player = this.state.players.find((candidate) => candidate.id === phase.playerId);
      return player?.isBot ? player.id : null;
    }

    if (phase.kind === 'turn') {
      const trade = this.state.trade;
      if (trade) {
        const responder = this.state.players.find((player) =>
          player.isBot && isTradeResponder(this.state, player.id) && !trade.responses[player.id],
        );
        if (responder) return responder.id;
      }
      const player = this.state.players.find((candidate) => candidate.id === phase.playerId);
      return player?.isBot ? player.id : null;
    }

    return null;
  }

  private schedule(): void {
    this.dispose();
    const { phase, turnNumber, turn } = this.state;
    if (phase.kind === 'gameOver') {
      this.turnDeadline = null;
      return;
    }
    const now = Date.now();
    if (turnNumber !== this.scheduledTurn) {
      this.scheduledTurn = turnNumber;
      this.botTradeUntil = 0;
      const seconds = this.setup.turnSeconds ?? DEFAULT_TURN_SECONDS;
      this.turnDeadline = seconds > 0 ? now + seconds * 1000 : null;
    }
    if (this.turnDeadline !== null) {
      const remaining = this.turnDeadline - now;
      this.turnTimer = setTimeout(() => this.advanceExpiredTurn(), Math.max(0, remaining));
      if (remaining <= 0) return;
    }

    const actor = this.nextBotActor();
    if (!actor) return;
    if (phase.kind === 'turn' && actor === turn.playerId && turn.hasRolled && !this.botTradeUntil) {
      this.botTradeUntil = now + BOT_TRADE_WINDOW_MS;
    }
    const delay = phase.kind === 'turn' ? 750 : 420;
    this.botTimer = setTimeout(() => this.playBot(actor), delay);
  }

  private playBot(actor: PlayerId): void {
    const now = Date.now();
    if (this.turnDeadline !== null && now >= this.turnDeadline) {
      this.advanceExpiredTurn();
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

  private advanceExpiredTurn(): void {
    const { phase, turn } = this.state;
    if (this.turnDeadline === null || phase.kind === 'gameOver' || phase.kind === 'setup') return;
    if (Date.now() < this.turnDeadline) {
      this.schedule();
      return;
    }
    if (phase.kind === 'turn') {
      this.apply(turn.playerId, { type: turn.hasRolled ? 'endTurn' : 'rollDice' });
      return;
    }

    // Finish required robber actions before advancing an expired turn.
    const actor = phase.kind === 'discard' ? Object.keys(phase.pending)[0] : phase.playerId;
    const command = actor && chooseBotCommand(this.state, actor);
    if (command) this.apply(actor, command);
  }
}
