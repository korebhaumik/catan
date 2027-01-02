import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import {
  DEFAULT_TABLE_SIZE,
  applyCommand,
  chooseBotCommand,
  createGame,
  DEFAULT_ROBBER_SECONDS,
  DEFAULT_ROLL_SECONDS,
  expiredTurnMove,
  MAX_OPEN_TRADES,
  nextBotActor,
  nextTurnClock,
  PORTRAIT_COLORS,
  supportsBoardMap,
  timedStep,
  toView,
  type CommandEnvelope,
  type GameCommand,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PortraitColor,
  type PlayerId,
  type PlayerInput,
  type TableSize,
  type TurnClock,
  type TurnTimers,
} from '@catan/game-engine';
import {
  MAX_ROOM_SPECTATORS,
  minimumRoomPlayers,
  PROTOCOL_VERSION,
  ROOM_CODE_LENGTH,
  parseClientMessage,
  serializeMessage,
  type ClientMessage,
  type GameConfigPatch,
  type ReplayData,
  type RoomPlayerView,
  type RoomSpectatorView,
  type RoomStatus,
  type RoomView,
  type ServerErrorCode,
  type ServerMessage,
} from '@catan/protocol';

const BOT_COLORS = [...PORTRAIT_COLORS].reverse();
const BOT_NAMES = ['Ada', 'Boris', 'Cleo', 'Dara', 'Eli'];
const BOT_TRADE_WINDOW_MS = 15_000;
// Clients render the newest 40 journal entries and diff new events by `seq`. Sending the whole
// log made every late-game update ~85 KB; a fixed tail keeps updates ~25-35 KB before compression.
export const VIEW_LOG_LIMIT = 80;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface Session {
  playerId: PlayerId;
  token: string;
  name: string | null;
  socket: WebSocket;
  roomCode: string | null;
}

interface RoomPlayer {
  id: PlayerId;
  name: string;
  color: PortraitColor;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
}

interface RoomSpectator {
  id: PlayerId;
  name: string;
  connected: boolean;
}

interface Room {
  code: string;
  hostId: PlayerId;
  capacity: TableSize;
  players: RoomPlayer[];
  /** Watchers without a seat. A seat belongs to its session token, so a returning player never lands here. */
  spectators: RoomSpectator[];
  status: RoomStatus;
  createdAt: number;
  startedAt: number | null;
  matchDurationMs: number | null;
  config: Partial<GameConfig>;
  boardSeed: string;
  timers: TurnTimers;
  clock: TurnClock | null;
  pausedAt: number | null;
  pauseVotes: Set<PlayerId>;
  game: GameState | null;
  gamePlayers: PlayerInput[];
  commands: CommandEnvelope[];
  seenCommandIds: Set<string>;
  botTimer: ReturnType<typeof setTimeout> | null;
  botTradeTurn: number;
  botTradeUntil: number;
  turnTimer: ReturnType<typeof setTimeout> | null;
  lastRoomMessage: string | null;
}

export interface RoomManagerOptions {
  botDelayMs?: number;
  onLog?: (message: string) => void;
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly sessionsByToken = new Map<string, Session>();
  private readonly sessionsByPlayer = new Map<PlayerId, Session>();
  private readonly botDelayMs: number;
  private readonly onLog: (message: string) => void;

  constructor(options: RoomManagerOptions = {}) {
    this.botDelayMs = options.botDelayMs ?? 450;
    this.onLog = options.onLog ?? (() => {});
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  get sessionCount(): number {
    return this.sessionsByPlayer.size;
  }

  connect(socket: WebSocket): Session {
    const token = randomBytes(24).toString('base64url');
    const session: Session = {
      playerId: `p_${randomUUID()}`,
      token,
      name: null,
      socket,
      roomCode: null,
    };
    this.sessionsByToken.set(token, session);
    this.sessionsByPlayer.set(session.playerId, session);
    this.send(session, this.welcomeMessage(session));
    return session;
  }

  disconnect(session: Session): void {
    if (this.sessionsByPlayer.get(session.playerId) !== session) return;
    // Keep the token -> session tombstone so a reconnect can restore this identity.
    this.sessionsByPlayer.delete(session.playerId);
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      session.roomCode = null;
      return;
    }
    const spectator = room.spectators.find((candidate) => candidate.id === session.playerId);
    if (spectator) {
      spectator.connected = false;
      this.broadcastRoom(room);
      return;
    }
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    if (!player) {
      session.roomCode = null;
      return;
    }
    player.connected = false;
    this.broadcastRoom(room);
    this.broadcastView(room);
  }

  handleRaw(session: Session, raw: string): void {
    const message = parseClientMessage(raw);
    if (!message) {
      this.fail(session, 'BAD_MESSAGE', 'The message could not be parsed.');
      return;
    }
    this.handleMessage(session, message);
  }

  dispose(): void {
    for (const room of this.rooms.values()) this.clearGameTimers(room);
    this.rooms.clear();
    this.sessionsByToken.clear();
    this.sessionsByPlayer.clear();
  }

  private handleMessage(session: Session, message: ClientMessage): void {
    switch (message.type) {
      case 'auth':
        this.handleAuth(session, message.token, message.name);
        return;
      case 'createRoom':
        this.handleCreateRoom(session, message);
        return;
      case 'joinRoom':
        this.handleJoinRoom(session, message.roomCode, message.name, message.color, message.spectate);
        return;
      case 'leaveRoom':
        this.handleLeaveRoom(session);
        return;
      case 'addBot':
        this.handleAddBot(session);
        return;
      case 'removeBot':
        this.handleRemoveBot(session, message.playerId);
        return;
      case 'updateRoomOptions':
        this.handleUpdateRoomOptions(session, message);
        return;
      case 'startGame':
        this.handleStartGame(session);
        return;
      case 'rematch':
        this.handleRematch(session);
        return;
      case 'pauseVote':
        this.handlePauseVote(session, message.paused, message.vote);
        return;
      case 'command':
        this.handleCommand(session, message.commandId, message.command);
        return;
      case 'requestReplay':
        this.handleReplayRequest(session);
        return;
      case 'ping':
        this.send(session, { type: 'pong', at: message.at });
        return;
      default: {
        const exhaustive: never = message;
        this.onLog(`Unhandled message ${String(exhaustive)}`);
      }
    }
  }

  private handleAuth(session: Session, token: string | undefined, name: string | undefined): void {
    if (token) {
      const existing = this.sessionsByToken.get(token);
      if (existing && existing !== session) {
        this.transferIdentity(session, existing);
      }
    }
    if (name) session.name = name;
    const room = session.roomCode ? this.rooms.get(session.roomCode) : undefined;
    // Restore whichever role this token held: a seated player stays seated, a spectator keeps watching.
    const member = room
      ? room.players.find((candidate) => candidate.id === session.playerId) ??
        room.spectators.find((candidate) => candidate.id === session.playerId)
      : undefined;
    if (!room || !member) session.roomCode = null;
    this.send(session, this.welcomeMessage(session));
    if (room && member) {
      member.connected = true;
      this.broadcastRoom(room);
      this.sendViewTo(session, room);
    }
  }

  private transferIdentity(session: Session, existing: Session): void {
    this.sessionsByToken.delete(session.token);
    this.sessionsByPlayer.delete(session.playerId);
    this.sessionsByToken.delete(existing.token);
    this.sessionsByPlayer.delete(existing.playerId);
    session.playerId = existing.playerId;
    session.token = existing.token;
    session.name = existing.name;
    session.roomCode = existing.roomCode;
    this.sessionsByToken.set(session.token, session);
    this.sessionsByPlayer.set(session.playerId, session);
    try {
      existing.socket.close(4001, 'Replaced by a new connection');
    } catch {
      existing.socket.terminate();
    }
    this.onLog(`Session ${session.playerId} reconnected`);
  }

  private handleCreateRoom(
    session: Session,
    { name, config, color = PORTRAIT_COLORS[0], capacity = DEFAULT_TABLE_SIZE }: Extract<ClientMessage, { type: 'createRoom' }>,
  ): void {
    if (session.roomCode) {
      this.fail(session, 'INVALID_STATE', 'You are already in a room.');
      return;
    }
    if (config?.mapId && !supportsBoardMap(config.mapId, capacity)) {
      this.fail(session, 'INVALID_STATE', 'That map does not support the selected room size.');
      return;
    }
    const code = this.allocateRoomCode();
    const room: Room = {
      code,
      hostId: session.playerId,
      capacity,
      players: [
        {
          id: session.playerId,
          name,
          color,
          isBot: false,
          isHost: true,
          connected: true,
        },
      ],
      spectators: [],
      status: 'lobby',
      createdAt: Date.now(),
      startedAt: null,
      matchDurationMs: null,
      config: this.normalizeConfig(config),
      boardSeed: '',
      timers: { rollSeconds: DEFAULT_ROLL_SECONDS, robberSeconds: DEFAULT_ROBBER_SECONDS, turnSeconds: 0 },
      clock: null,
      pausedAt: null,
      pauseVotes: new Set(),
      game: null,
      gamePlayers: [],
      commands: [],
      seenCommandIds: new Set(),
      botTimer: null,
      botTradeTurn: 0,
      botTradeUntil: 0,
      turnTimer: null,
      lastRoomMessage: null,
    };
    this.rooms.set(code, room);
    session.name = name;
    session.roomCode = code;
    this.onLog(`Room ${code} created by ${name}`);
    this.broadcastRoom(room);
  }

  private handleJoinRoom(
    session: Session,
    roomCode: string,
    name: string,
    requestedColor?: PortraitColor,
    spectate?: boolean,
  ): void {
    const room = this.rooms.get(roomCode);
    if (!room) {
      this.fail(session, 'ROOM_NOT_FOUND', `Room ${roomCode} does not exist.`);
      return;
    }
    if (session.roomCode === room.code) {
      this.handleRejoin(session, room, name, requestedColor, spectate);
      return;
    }
    if (session.roomCode) {
      this.fail(session, 'INVALID_STATE', 'You are already in a room.');
      return;
    }
    // Seats are fixed once the game starts, so anyone arriving later watches.
    if (spectate || room.status !== 'lobby') {
      if (!this.addSpectator(session, room, name)) return;
      session.name = name;
      session.roomCode = room.code;
      this.onLog(`${name} is spectating room ${room.code}`);
      this.broadcastRoom(room);
      this.sendViewTo(session, room);
      return;
    }
    if (!this.seatPlayer(session, room, name, requestedColor)) return;
    session.name = name;
    session.roomCode = room.code;
    this.onLog(`${name} joined room ${room.code}`);
    this.broadcastRoom(room);
  }

  /**
   * A member sends joinRoom again to rename, or in the lobby to switch between a seat and spectating.
   * A switch keeps the current name: the client may not have seen its own latest rename yet.
   */
  private handleRejoin(
    session: Session,
    room: Room,
    requestedName: string,
    requestedColor: PortraitColor | undefined,
    spectate: boolean | undefined,
  ): void {
    const player = room.players.find((candidate) => candidate.id === session.playerId);
    const spectator = room.spectators.find((candidate) => candidate.id === session.playerId);
    const switching = spectate !== undefined && spectate === Boolean(player);
    const name = (switching ? (player ?? spectator)?.name : undefined) ?? requestedName;
    if (switching) {
      if (room.status !== 'lobby') {
        this.fail(session, 'GAME_IN_PROGRESS', 'You can only change between playing and spectating in the lobby.');
        return;
      }
      if (player) {
        if (room.hostId === session.playerId) {
          this.fail(session, 'INVALID_STATE', 'The host keeps a seat. Leave the room to stop playing.');
          return;
        }
        if (!this.addSpectator(session, room, name)) return;
        room.players = room.players.filter((candidate) => candidate.id !== session.playerId);
      } else {
        if (!this.seatPlayer(session, room, name, requestedColor)) return;
        room.spectators = room.spectators.filter((candidate) => candidate.id !== session.playerId);
      }
    } else {
      // The running match copied the seated names when it started.
      if (player && room.status !== 'lobby' && player.name !== name) {
        this.fail(session, 'GAME_IN_PROGRESS', 'The game started before your new name was saved. You can change it in the next lobby.');
        return;
      }
      if (player) player.name = name;
      if (spectator) spectator.name = name;
    }
    session.name = name;
    this.broadcastRoom(room);
    this.sendViewTo(session, room);
  }

  private seatPlayer(session: Session, room: Room, name: string, requestedColor?: PortraitColor): boolean {
    if (room.players.length >= room.capacity) {
      this.fail(session, 'ROOM_FULL', 'That room is full. You can still join as a spectator.');
      return false;
    }
    const available = PORTRAIT_COLORS.filter((color) => !room.players.some((player) => player.color === color));
    const color = requestedColor ?? available[0];
    if (!color || !available.includes(color)) {
      this.fail(session, 'PORTRAIT_TAKEN', 'That portrait is already in use. Choose another portrait and join again.');
      return false;
    }
    room.players.push({
      id: session.playerId,
      name,
      color,
      isBot: false,
      isHost: false,
      connected: true,
    });
    return true;
  }

  private addSpectator(session: Session, room: Room, name: string): boolean {
    if (room.spectators.length >= MAX_ROOM_SPECTATORS) {
      // Make room by forgetting spectators who dropped; they can join again from the link.
      room.spectators = room.spectators.filter((spectator) => spectator.connected);
    }
    if (room.spectators.length >= MAX_ROOM_SPECTATORS) {
      this.fail(session, 'ROOM_FULL', 'That room has no space for more spectators.');
      return false;
    }
    room.spectators.push({ id: session.playerId, name, connected: true });
    return true;
  }

  private handleLeaveRoom(session: Session): void {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      session.roomCode = null;
      this.send(session, { type: 'leftRoom' });
      return;
    }
    if (room.spectators.some((spectator) => spectator.id === session.playerId)) {
      session.roomCode = null;
      room.spectators = room.spectators.filter((spectator) => spectator.id !== session.playerId);
      this.send(session, { type: 'leftRoom' });
      this.broadcastRoom(room);
      return;
    }
    if (room.status === 'playing') {
      this.fail(session, 'INVALID_STATE', 'You cannot leave a game in progress. Close the tab to disconnect.');
      return;
    }
    session.roomCode = null;
    this.removePlayerFromRoom(room, session.playerId);
    this.send(session, { type: 'leftRoom' });
    this.broadcastRoom(room);
  }

  private removePlayerFromRoom(room: Room, playerId: PlayerId): void {
    room.players = room.players.filter((player) => player.id !== playerId);
    const humans = room.players.filter((player) => !player.isBot);
    if (humans.length === 0) {
      this.destroyRoom(room);
      return;
    }
    if (room.hostId === playerId) {
      const nextHost = humans[0];
      if (nextHost) {
        room.hostId = nextHost.id;
        room.players = room.players.map((player) => ({
          ...player,
          isHost: player.id === nextHost.id,
        }));
      }
    }
  }

  private handleAddBot(session: Session): void {
    const room = this.requireHostedLobby(session);
    if (!room) return;
    if (room.players.length >= room.capacity) {
      this.fail(session, 'INVALID_STATE', 'The room is already full.');
      return;
    }
    const name =
      BOT_NAMES.find((candidate) => !room.players.some((player) => player.name === candidate)) ??
      `Bot ${room.players.length + 1}`;
    const color = BOT_COLORS.find((color) => !room.players.some((player) => player.color === color));
    if (!color) return;
    room.players.push({
      id: `bot_${randomUUID()}`,
      name,
      color,
      isBot: true,
      isHost: false,
      connected: true,
    });
    this.broadcastRoom(room);
  }

  private handleRemoveBot(session: Session, playerId: PlayerId): void {
    const room = this.requireHostedLobby(session);
    if (!room) return;
    const player = room.players.find((candidate) => candidate.id === playerId);
    if (!player || !player.isBot) {
      this.fail(session, 'INVALID_STATE', 'That player is not a bot in this room.');
      return;
    }
    room.players = room.players.filter((candidate) => candidate.id !== playerId);
    this.broadcastRoom(room);
  }

  private handleUpdateRoomOptions(session: Session, options: Extract<ClientMessage, { type: 'updateRoomOptions' }>): void {
    const room = this.requireHostedLobby(session);
    if (!room) return;
    if (options.config.mapId && !supportsBoardMap(options.config.mapId, room.capacity)) {
      this.fail(session, 'INVALID_STATE', 'That map does not support the selected room size.');
      return;
    }
    const names = new Map(options.bots.map(({ playerId, name }) => [playerId, name]));
    if ([...names.keys()].some((id) => !room.players.some((player) => player.id === id && player.isBot))) {
      this.fail(session, 'INVALID_STATE', 'You can only rename bots in this room.');
      return;
    }
    room.config = { ...room.config, ...this.normalizeConfig(options.config) };
    room.boardSeed = options.boardSeed;
    room.timers = {
      turnSeconds: options.turnSeconds,
      rollSeconds: options.rollSeconds ?? room.timers.rollSeconds,
      robberSeconds: options.robberSeconds ?? room.timers.robberSeconds,
    };
    for (const player of room.players) player.name = names.get(player.id) ?? player.name;
    this.broadcastRoom(room);
  }

  private handleStartGame(session: Session): void {
    const room = this.requireHostedLobby(session);
    if (!room) return;
    const minimum = minimumRoomPlayers(room.capacity);
    if (room.players.length < minimum) {
      this.fail(
        session,
        'INVALID_STATE',
        `A game needs at least ${minimum} players. Add bots to fill empty seats.`,
      );
      return;
    }
    if (room.players.some((player) => !player.isBot && !player.connected)) {
      this.fail(session, 'INVALID_STATE', 'Every human player must be connected before the game starts.');
      return;
    }
    const gamePlayers: PlayerInput[] = room.players.map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      isBot: player.isBot,
    }));
    room.gamePlayers = gamePlayers;
    room.game = createGame({
      // The public game ID and board seed must not reveal the gameplay RNG seed.
      gameId: `game-${randomUUID()}`,
      seed: `${Date.now()}-${randomUUID()}`,
      ...(room.boardSeed ? { boardSeed: room.boardSeed } : {}),
      config: {
        ...room.config,
        allowOffersToActiveBot: true,
        closeDeclinedTrades: true,
        maxOpenTrades: MAX_OPEN_TRADES,
        anyCardTrades: true,
      },
      players: gamePlayers,
    });
    room.status = 'playing';
    room.clock = null;
    room.pausedAt = null;
    room.pauseVotes.clear();
    room.botTradeTurn = 0;
    room.botTradeUntil = 0;
    room.startedAt = Date.now();
    room.matchDurationMs = null;
    room.commands = [];
    room.seenCommandIds.clear();
    this.onLog(`Room ${room.code} started with ${gamePlayers.length} players`);
    this.afterGameChange(room);
  }

  private handleRematch(session: Session): void {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      this.fail(session, 'NOT_IN_ROOM', 'You are not in a room.');
      return;
    }
    if (room.hostId !== session.playerId) {
      this.fail(session, 'NOT_HOST', 'Only the host can start a rematch.');
      return;
    }
    if (room.status !== 'finished') {
      this.fail(session, 'INVALID_STATE', 'The game is not finished yet.');
      return;
    }
    if (room.botTimer) clearTimeout(room.botTimer);
    room.botTimer = null;
    room.game = null;
    room.gamePlayers = [];
    room.commands = [];
    room.seenCommandIds.clear();
    room.status = 'lobby';
    room.startedAt = null;
    this.broadcastRoom(room);
  }

  private handlePauseVote(session: Session, paused: boolean, vote: boolean): void {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      this.fail(session, 'NOT_IN_ROOM', 'You are not in a room.');
      return;
    }
    if (room.status !== 'playing') {
      this.fail(session, 'INVALID_STATE', 'You can only vote during a game.');
      return;
    }
    if (this.sessionsByPlayer.get(session.playerId) !== session ||
      !room.players.some((player) => player.id === session.playerId && !player.isBot && player.connected)) {
      this.fail(session, 'INVALID_STATE', 'Only connected human players can vote.');
      return;
    }
    if (paused === (room.pausedAt !== null)) {
      this.sendViewTo(session, room);
      return;
    }
    if (vote) room.pauseVotes.add(session.playerId);
    else room.pauseVotes.delete(session.playerId);
    if (room.pauseVotes.size >= this.pauseVotesRequired(room)) {
      room.pauseVotes.clear();
      const now = Date.now();
      if (room.pausedAt === null) {
        room.pausedAt = now;
        this.clearGameTimers(room);
      } else {
        const elapsed = now - room.pausedAt;
        if (room.clock && room.clock.deadline !== null) room.clock.deadline += elapsed;
        if (room.botTradeUntil) room.botTradeUntil += elapsed;
        room.pausedAt = null;
        this.scheduleTurn(room);
        this.scheduleBots(room);
      }
    }
    this.broadcastView(room);
  }

  private pauseVotesRequired(room: Room): number {
    return Math.ceil(room.players.filter((player) => !player.isBot).length / 2);
  }

  private handleCommand(session: Session, commandId: string, command: GameCommand): void {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      this.fail(session, 'NOT_IN_ROOM', 'You are not in a room.');
      return;
    }
    if (room.status !== 'playing' || !room.game) {
      this.fail(session, 'GAME_NOT_STARTED', 'The game has not started.');
      return;
    }
    const player = room.players.find(
      (candidate) => candidate.id === session.playerId && !candidate.isBot,
    );
    if (!player) {
      const watching = room.spectators.some((spectator) => spectator.id === session.playerId);
      this.fail(session, 'INVALID_STATE', watching ? 'Spectators cannot make moves.' : 'You are not a player in this game.');
      return;
    }
    if (room.seenCommandIds.has(commandId)) {
      this.sendViewTo(session, room);
      return;
    }
    if (room.pausedAt !== null) {
      this.fail(session, 'INVALID_STATE', 'The game is paused.');
      return;
    }
    const deadline = room.clock?.deadline ?? null;
    if (deadline !== null && Date.now() >= deadline) {
      this.advanceExpiredStep(room);
      this.fail(session, 'INVALID_STATE', 'Time ran out for that move.');
      return;
    }
    const result = applyCommand(room.game, session.playerId, command);
    if (!result.ok) {
      this.send(session, {
        type: 'commandRejected',
        commandId,
        error: result.error,
      });
      return;
    }
    room.seenCommandIds.add(commandId);
    room.commands.push({ commandId, playerId: session.playerId, command });
    room.game = result.state;
    this.afterGameChange(room, result.events);
  }

  private handleReplayRequest(session: Session): void {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room || !room.game) {
      this.fail(session, 'GAME_NOT_STARTED', 'There is no game to replay.');
      return;
    }
    if (room.status !== 'finished') {
      this.fail(session, 'GAME_IN_PROGRESS', 'Replays are available after the game ends.');
      return;
    }
    const replay: ReplayData = {
      gameId: room.game.gameId,
      seed: room.game.seed,
      ...(room.boardSeed ? { boardSeed: room.boardSeed } : {}),
      config: room.game.config,
      players: room.gamePlayers,
      commands: room.commands,
    };
    this.send(session, { type: 'replay', replay });
  }

  private afterGameChange(room: Room, events: readonly GameEvent[] = []): void {
    if (room.game?.phase.kind === 'gameOver' && room.status !== 'finished') {
      room.status = 'finished';
      if (room.startedAt !== null) room.matchDurationMs = Math.max(0, Date.now() - room.startedAt);
      this.clearGameTimers(room);
      this.onLog(`Room ${room.code} finished. Winner: ${room.game.winnerId}`);
    }
    this.scheduleTurn(room, events);
    // Most moves leave the lobby view untouched; only the game view needs to go out.
    this.broadcastRoom(room, { skipUnchanged: true });
    this.broadcastView(room);
    if (room.status === 'playing') this.scheduleBots(room);
  }

  private scheduleTurn(room: Room, events: readonly GameEvent[] = []): void {
    if (room.pausedAt !== null) return;
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.turnTimer = null;
    room.clock = room.status === 'playing' && room.game
      ? nextTurnClock(room.clock, room.game, room.timers, Date.now(), events)
      : null;
    const deadline = room.clock?.deadline ?? null;
    if (deadline === null) return;
    const expire = () => {
      const remaining = deadline - Date.now();
      if (remaining > 0) room.turnTimer = setTimeout(expire, remaining);
      else this.advanceExpiredStep(room);
    };
    room.turnTimer = setTimeout(expire, Math.max(0, deadline - Date.now()));
  }

  /** Finish the step whose clock ran out. The next step then starts on its own clock. */
  private advanceExpiredStep(room: Room): void {
    if (room.status !== 'playing' || !room.game || !room.clock || room.pausedAt !== null) return;
    const { turnNumber, step } = room.clock;
    while (room.game.turnNumber === turnNumber && timedStep(room.game.phase) === step) {
      const move = expiredTurnMove(room.game);
      if (!move) break;
      const { actorId, command } = move;
      const result = applyCommand(room.game, actorId, command);
      if (!result.ok) {
        this.onLog(`Expired ${step} command ${command.type} failed: ${result.error.code} ${result.error.message}`);
        break;
      }
      room.commands.push({ commandId: `timeout-${room.commands.length + 1}`, playerId: actorId, command });
      room.game = result.state;
    }
    if (room.game.turnNumber === turnNumber && timedStep(room.game.phase) === step) {
      room.clock = { ...room.clock, deadline: null };
    }
    this.afterGameChange(room);
  }

  private scheduleBots(room: Room): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
    if (room.status !== 'playing' || !room.game || room.pausedAt !== null) return;
    if (room.botTradeTurn !== room.game.turnNumber) {
      room.botTradeTurn = room.game.turnNumber;
      room.botTradeUntil = 0;
    }
    const actorId = nextBotActor(room.game);
    if (!actorId) return;
    const { phase, turn } = room.game;
    if (phase.kind === 'turn' && actorId === turn.playerId && turn.hasRolled && !room.botTradeUntil) {
      room.botTradeUntil = Date.now() + BOT_TRADE_WINDOW_MS;
    }
    room.botTimer = setTimeout(() => this.playBot(room, actorId), this.botDelayMs);
  }

  private playBot(room: Room, actorId: PlayerId): void {
    room.botTimer = null;
    if (room.status !== 'playing' || !room.game || room.pausedAt !== null) return;
    const now = Date.now();
    const deadline = room.clock?.deadline ?? null;
    if (deadline !== null && now >= deadline) {
      this.advanceExpiredStep(room);
      return;
    }
    const command = chooseBotCommand(room.game, actorId);
    if (!command) {
      this.onLog(`Bot ${actorId} found no legal command`);
      return;
    }
    // Keep the turn open for human trade offers, as in local games.
    if (command.type === 'endTurn' && now < room.botTradeUntil) {
      room.botTimer = setTimeout(() => this.playBot(room, actorId), room.botTradeUntil - now);
      return;
    }
    const result = applyCommand(room.game, actorId, command);
    if (!result.ok) {
      this.onLog(
        `Bot ${actorId} produced an illegal command ${command.type}: ${result.error.code} ${result.error.message}`,
      );
      return;
    }
    room.commands.push({
      commandId: `bot-${room.commands.length + 1}`,
      playerId: actorId,
      command,
    });
    room.game = result.state;
    this.afterGameChange(room, result.events);
  }

  private requireHostedLobby(session: Session): Room | null {
    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room) {
      this.fail(session, 'NOT_IN_ROOM', 'You are not in a room.');
      return null;
    }
    if (room.hostId !== session.playerId) {
      this.fail(session, 'NOT_HOST', 'Only the host can do that.');
      return null;
    }
    if (room.status !== 'lobby') {
      this.fail(session, 'INVALID_STATE', 'That action is only available in the lobby.');
      return null;
    }
    return room;
  }

  private toRoomView(room: Room): RoomView {
    const players: RoomPlayerView[] = room.players.map((player, seat) => ({
      id: player.id,
      name: player.name,
      seat,
      color: player.color,
      isBot: player.isBot,
      isHost: player.isHost,
      connected: player.connected,
    }));
    const spectators: RoomSpectatorView[] = room.spectators.map(({ id, name, connected }) => ({ id, name, connected }));
    return {
      code: room.code,
      status: room.status,
      hostId: room.hostId,
      capacity: room.capacity,
      players,
      spectators,
      config: room.config,
      boardSeed: room.boardSeed,
      ...room.timers,
      canStart:
        room.status === 'lobby' &&
        room.players.length >= minimumRoomPlayers(room.capacity) &&
        room.players.every((player) => player.isBot || player.connected),
      createdAt: room.createdAt,
      startedAt: room.startedAt,
    };
  }

  private welcomeMessage(session: Session): ServerMessage {
    return {
      type: 'welcome',
      protocolVersion: PROTOCOL_VERSION,
      token: session.token,
      playerId: session.playerId,
      name: session.name,
      roomCode: session.roomCode,
    };
  }

  private broadcastRoom(room: Room, { skipUnchanged = false }: { skipUnchanged?: boolean } = {}): void {
    if (!this.rooms.has(room.code)) return;
    const message = serializeMessage({ type: 'room', room: this.toRoomView(room) });
    if (skipUnchanged && message === room.lastRoomMessage) return;
    room.lastRoomMessage = message;
    for (const session of this.memberSessions(room)) this.sendRaw(session, message);
  }

  private broadcastView(room: Room): void {
    if (!room.game) return;
    for (const session of this.memberSessions(room)) this.sendViewTo(session, room);
  }

  /** Connected sessions of the room's human players and spectators. */
  private *memberSessions(room: Room): Generator<Session> {
    for (const member of [...room.players.filter((player) => !player.isBot), ...room.spectators]) {
      const session = this.sessionsByPlayer.get(member.id);
      if (session) yield session;
    }
  }

  private sendViewTo(session: Session, room: Room): void {
    if (!room.game) return;
    const seated = room.players.some((player) => player.id === session.playerId && !player.isBot);
    // Spectators get the public view: no hand, no dev cards, no legal moves, private events redacted.
    const view = toView(room.game, seated ? session.playerId : null, { logLimit: VIEW_LOG_LIMIT });
    if (room.matchDurationMs !== null) view.matchDurationMs = room.matchDurationMs;
    view.players = view.players.map((player) => {
      const roomPlayer = room.players.find((candidate) => candidate.id === player.id);
      return { ...player, connected: roomPlayer?.connected ?? player.connected };
    });
    const paused = room.pausedAt !== null;
    const deadline = room.clock?.deadline ?? null;
    this.send(session, {
      type: 'view',
      view,
      turnDeadline: paused ? null : deadline,
      ...(room.status === 'playing' ? {
        pause: {
          paused,
          remainingTurnMs: room.pausedAt === null || deadline === null
            ? null
            : Math.max(0, deadline - room.pausedAt),
          // Only seated players vote; without `vote` the client shows no pause control.
          ...(seated ? {
            vote: {
              count: room.pauseVotes.size,
              required: this.pauseVotesRequired(room),
              voted: room.pauseVotes.has(session.playerId),
            },
          } : {}),
        },
      } : {}),
    });
  }

  private send(session: Session, message: ServerMessage): void {
    this.sendRaw(session, serializeMessage(message));
  }

  private sendRaw(session: Session, raw: string): void {
    if (session.socket.readyState !== WebSocket.OPEN) return;
    session.socket.send(raw);
  }

  private fail(session: Session, code: ServerErrorCode, message: string): void {
    this.send(session, { type: 'error', code, message });
  }

  private normalizeConfig(patch: GameConfigPatch | undefined): Partial<GameConfig> {
    if (!patch) return {};
    const config: Partial<GameConfig> = {};
    if (patch.mapId !== undefined) config.mapId = patch.mapId;
    if (patch.victoryPoints !== undefined) config.victoryPoints = patch.victoryPoints;
    if (patch.hideBankCounts !== undefined) config.hideBankCounts = patch.hideBankCounts;
    if (patch.bankScarcity !== undefined) config.bankScarcity = patch.bankScarcity;
    if (patch.friendlyRobber !== undefined) config.friendlyRobber = patch.friendlyRobber;
    if (patch.hiddenVictoryPoints !== undefined) {
      config.hiddenVictoryPoints = patch.hiddenVictoryPoints;
    }
    if (patch.allowDomesticTrade !== undefined) config.allowDomesticTrade = patch.allowDomesticTrade;
    if (patch.allowTradeBeforeRoll !== undefined) {
      config.allowTradeBeforeRoll = patch.allowTradeBeforeRoll;
    }
    if (patch.discardLimit !== undefined) config.discardLimit = patch.discardLimit;
    return config;
  }

  private allocateRoomCode(): string {
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      let code = '';
      for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
        code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Could not allocate a room code');
  }

  private clearGameTimers(room: Room): void {
    if (room.botTimer) clearTimeout(room.botTimer);
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.botTimer = null;
    room.turnTimer = null;
  }

  private destroyRoom(room: Room): void {
    this.clearGameTimers(room);
    for (const spectator of room.spectators) {
      const session = this.sessionsByPlayer.get(spectator.id);
      if (session?.roomCode === room.code) {
        session.roomCode = null;
        this.send(session, { type: 'leftRoom' });
      }
    }
    room.spectators = [];
    this.rooms.delete(room.code);
    this.onLog(`Room ${room.code} closed`);
  }
}
