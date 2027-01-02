import type { GameCommand, GameView, PortraitColor, TableSize } from '@catan/game-engine';
import {
  parseServerMessage,
  serializeMessage,
  type ClientMessage,
  type PauseView,
  type ReplayData,
  type RoomPlayerView,
  type RoomSpectatorView,
  type RoomView,
  type ServerMessage,
} from '@catan/protocol';
import { MAX_PLAYER_NAME_LENGTH, NAME_CHOSEN_KEY, NAME_KEY, randomPlayerName } from './playerName';
import type { GameSession } from './session';

const TOKEN_KEY = 'catan.guestToken';
// A phone can suspend a PWA without closing its socket. After a resume, wait this long for any
// server message before treating the socket as dead and reconnecting.
const RESUME_PROBE_MS = 3_000;

type ConnectionState = 'connecting' | 'online' | 'offline';

function resolveSocketUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured;
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8787/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.hostname}:8787/ws`;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private mode or storage disabled: the session still works for this tab.
  }
}

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export interface RemoteSessionOptions {
  url?: string;
  name?: string | null;
}

export class RemoteSession implements GameSession {
  // Each update replaces the whole view, so skip deep proxies over the board and log.
  view = $state.raw<GameView | null>(null);
  turnDeadline = $state<number | null>(null);
  pause = $state<PauseView | null>(null);
  room = $state<RoomView | null>(null);
  error = $state<string | null>(null);
  lastMessage = $state('');
  connection = $state<ConnectionState>('connecting');
  humanId = $state<string | null>(null);
  replay = $state.raw<ReplayData | null>(null);

  private socket: WebSocket | null = null;
  private token: string | null = null;
  private storedName: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private closed = false;
  private networkAvailable = true;
  private awaitingInitialWelcome = false;
  private awaitingAuthWelcome = false;
  private autoDownloadReplay = false;
  /** A lobby change missed the start. Other players' moves must not wipe that error before it is read. */
  private lateForLobby = false;
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly url: string;

  constructor(options: RemoteSessionOptions = {}) {
    this.url = options.url ?? resolveSocketUrl();
    this.token = readStorage(TOKEN_KEY);
    this.storedName = options.name ?? readStorage(NAME_KEY);
  }

  get spectating(): boolean {
    const id = this.humanId;
    return Boolean(id && this.room?.spectators?.some((spectator) => spectator.id === id));
  }

  /** This player's own entry in the room, seated or watching. */
  get member(): RoomPlayerView | RoomSpectatorView | null {
    const id = this.humanId;
    return this.room?.players.find((player) => player.id === id)
      ?? this.room?.spectators?.find((spectator) => spectator.id === id) ?? null;
  }

  get canRestart(): boolean {
    return this.room?.status === 'finished' && this.room.hostId === this.humanId;
  }

  get restartLabel(): string {
    return this.canRestart ? 'Play another game' : 'Waiting for the host';
  }

  get playerName(): string | null {
    return this.storedName;
  }

  connect(): void {
    if (this.closed || !this.networkAvailable) return;
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.connection = 'connecting';
    this.awaitingInitialWelcome = true;
    this.awaitingAuthWelcome = false;
    const socket = new WebSocket(this.url);
    this.socket = socket;

    socket.addEventListener('message', (event) => {
      if (this.socket !== socket) return;
      this.clearProbe();
      const message = parseServerMessage(String(event.data));
      if (message) this.handleMessage(message);
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.clearProbe();
      this.socket = null;
      this.connection = 'offline';
      this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      if (this.socket !== socket) return;
      this.error = 'The game server is unreachable. Retrying…';
    });
  }

  setNetworkAvailable(available: boolean): void {
    this.networkAvailable = available;
    if (available) this.connect();
    else {
      this.closeConnection();
      this.error = null;
    }
  }

  /**
   * Check the connection after the app returns to the foreground. A socket the OS dropped while
   * the PWA was suspended can still report OPEN, so moves would vanish until the next timeout.
   */
  resume(): void {
    if (this.closed || !this.networkAvailable) return;
    const socket = this.socket;
    if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
      this.reconnectAttempts = 0;
      this.socket = null;
      this.connect();
      return;
    }
    if (socket.readyState !== WebSocket.OPEN || this.probeTimer) return;
    socket.send(serializeMessage({ type: 'ping', at: Date.now() }));
    this.probeTimer = setTimeout(() => {
      this.probeTimer = null;
      if (this.socket !== socket) return;
      this.socket = null;
      socket.close();
      this.connection = 'offline';
      this.reconnectAttempts = 0;
      this.connect();
    }, RESUME_PROBE_MS);
  }

  private clearProbe(): void {
    if (this.probeTimer) clearTimeout(this.probeTimer);
    this.probeTimer = null;
  }

  private closeConnection(): void {
    this.clearProbe();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.connection = 'offline';
  }

  disconnect(): void {
    this.closed = true;
    this.closeConnection();
  }

  send(command: GameCommand): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.error = 'Not connected to the game server.';
      return;
    }
    this.error = null;
    this.lateForLobby = false;
    const message: ClientMessage = {
      type: 'command',
      commandId: randomId(),
      command,
    };
    this.socket.send(serializeMessage(message));
  }

  setPauseVote(paused: boolean, vote: boolean): void {
    this.sendMessage({ type: 'pauseVote', paused, vote });
  }

  restart(): void {
    if (this.room?.status !== 'finished') return;
    if (!this.canRestart) {
      this.error = 'Only the host can start a rematch.';
      return;
    }
    this.sendMessage({ type: 'rematch' });
  }

  createRoom(name: string, color: PortraitColor, capacity: TableSize): void {
    this.sendMessage({ type: 'createRoom', color, capacity, name: this.chooseName(name) });
  }

  /** Take a seat, or watch with `spectate`. A game already under way always seats newcomers as spectators. */
  joinRoom(roomCode: string, name: string, color: PortraitColor, spectate = false): void {
    const playerName = this.chooseName(name);
    const code = roomCode.trim().toUpperCase();
    if (!code) {
      this.error = 'Enter a room code.';
      return;
    }
    this.sendMessage({
      type: 'joinRoom', color, roomCode: code, name: playerName, ...(spectate ? { spectate } : {}),
    });
  }

  /** Change this player's name without leaving the room. The server treats a repeated join as a rename. */
  rename(name: string): void {
    if (!this.room) return;
    writeStorage(NAME_CHOSEN_KEY, 'true');
    this.sendMessage({ type: 'joinRoom', roomCode: this.room.code, name });
  }

  /** Switch between a seat and spectating while the room is in the lobby. */
  setSpectating(spectate: boolean, color: PortraitColor): void {
    if (!this.room) return;
    this.sendMessage({ type: 'joinRoom', roomCode: this.room.code, name: this.member?.name ?? this.rememberName(''), color, spectate });
  }

  leaveRoom(): void {
    this.sendMessage({ type: 'leaveRoom' });
  }

  addBot(): void {
    this.sendMessage({ type: 'addBot' });
  }

  removeBot(playerId: string): void {
    this.sendMessage({ type: 'removeBot', playerId });
  }

  updateRoomOptions(options: Omit<Extract<ClientMessage, { type: 'updateRoomOptions' }>, 'type'>): void {
    this.sendMessage({ type: 'updateRoomOptions', ...options });
  }

  startGame(): void {
    this.sendMessage({ type: 'startGame' });
  }

  requestReplay(): void {
    this.sendMessage({ type: 'requestReplay' });
  }

  downloadReplay(): void {
    if (!this.replay) {
      this.autoDownloadReplay = true;
      this.requestReplay();
      return;
    }
    this.saveReplay(this.replay);
  }

  private saveReplay(replay: ReplayData): void {
    const blob = new Blob([JSON.stringify(replay, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `catan-replay-${replay.gameId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private chooseName(name: string): string {
    writeStorage(NAME_CHOSEN_KEY, 'true');
    return this.rememberName(name);
  }

  private rememberName(name: string): string {
    const playerName = name.trim().slice(0, MAX_PLAYER_NAME_LENGTH).trim() || this.storedName || randomPlayerName();
    this.storedName = playerName;
    writeStorage(NAME_KEY, playerName);
    return playerName;
  }

  private sendMessage(message: ClientMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.error = 'Not connected to the game server.';
      return;
    }
    this.error = null;
    this.lateForLobby = false;
    this.socket.send(serializeMessage(message));
  }

  private scheduleReconnect(): void {
    if (this.closed || !this.networkAvailable || this.reconnectTimer) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 10_000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case 'welcome':
        this.handleWelcome(message);
        return;
      case 'room':
        if (message.room.status === 'lobby') {
          this.replay = null;
          this.view = null;
          this.turnDeadline = null;
          this.pause = null;
        }
        this.room = message.room;
        // The room holds the current name. A link's `?name=` can be older than a rename made here.
        if (this.member) this.rememberName(this.member.name);
        return;
      case 'view': {
        const previousSeq = this.view?.seq ?? -1;
        const wasPaused = this.pause?.paused ?? false;
        if (this.view && this.view.gameId !== message.view.gameId) this.replay = null;
        // A server that predates several open offers sends only `trade`.
        this.view = message.view.trades ? message.view
          : { ...message.view, trades: message.view.trade ? [message.view.trade] : [] };
        this.turnDeadline = message.turnDeadline ?? null;
        this.pause = message.pause ?? null;
        if (!this.lateForLobby && (message.view.seq > previousSeq || (this.pause?.paused ?? false) !== wasPaused)) this.error = null;
        const latest = message.view.log.at(-1);
        if (latest) this.lastMessage = latest.message;
        return;
      }
      case 'leftRoom':
        this.room = null;
        this.view = null;
        this.turnDeadline = null;
        this.pause = null;
        this.replay = null;
        this.lastMessage = '';
        this.error = null;
        return;
      case 'commandRejected':
        this.autoDownloadReplay = false;
        this.error = `${message.error.code}: ${message.error.message}`;
        return;
      case 'error':
        this.autoDownloadReplay = false;
        this.error = `${message.code}: ${message.message}`;
        this.lateForLobby = message.code === 'GAME_IN_PROGRESS' && !this.spectating;
        return;
      case 'replay':
        this.replay = message.replay;
        if (this.autoDownloadReplay) {
          this.autoDownloadReplay = false;
          this.saveReplay(message.replay);
        }
        return;
      case 'pong':
        return;
      default: {
        const exhaustive: never = message;
        void exhaustive;
      }
    }
  }

  private handleWelcome(message: Extract<ServerMessage, { type: 'welcome' }>): void {
    if (this.awaitingInitialWelcome) {
      this.awaitingInitialWelcome = false;
      if (this.token) {
        this.awaitingAuthWelcome = true;
        this.sendMessage({ type: 'auth', token: this.token, name: this.storedName ?? undefined });
        return;
      }
      this.acceptWelcome(message);
      return;
    }
    if (this.awaitingAuthWelcome) {
      this.awaitingAuthWelcome = false;
      this.acceptWelcome(message);
      return;
    }
    this.acceptWelcome(message);
  }

  private acceptWelcome(message: Extract<ServerMessage, { type: 'welcome' }>): void {
    const previousPlayer = this.humanId;
    this.humanId = message.playerId;
    this.token = message.token;
    writeStorage(TOKEN_KEY, message.token);
    this.connection = 'online';
    this.reconnectAttempts = 0;
    this.error = null;
    if (message.name) {
      this.storedName = message.name;
      writeStorage(NAME_KEY, message.name);
    }
    if (message.roomCode) {
      return;
    }
    if (previousPlayer && this.room) {
      this.room = null;
      this.view = null;
      this.turnDeadline = null;
      this.pause = null;
      this.error = 'Your previous session expired. Create or join a room again.';
      return;
    }
  }
}
