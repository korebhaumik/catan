import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createBoard, createRng, type GameView } from '@catan/game-engine';
import type { ClientMessage, ServerMessage } from '@catan/protocol';
import { createCatanServer, type CatanServer } from '../src/server';

interface Waiter {
  matches: (message: ServerMessage) => boolean;
  resolve: (message: ServerMessage) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class TestClient {
  readonly socket: WebSocket;
  private readonly queue: ServerMessage[] = [];
  private readonly waiters: Waiter[] = [];

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.on('message', (data) => {
      this.deliver(JSON.parse(data.toString()) as ServerMessage);
    });
  }

  open(): Promise<void> {
    if (this.socket.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.socket.once('open', () => resolve());
      this.socket.once('error', reject);
    });
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  waitFor<T extends ServerMessage['type']>(
    type: T,
    predicate?: (message: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 5000,
  ): Promise<Extract<ServerMessage, { type: T }>> {
    const matches = (message: ServerMessage): message is Extract<ServerMessage, { type: T }> =>
      message.type === type &&
      (!predicate || predicate(message as Extract<ServerMessage, { type: T }>));
    const existingIndex = this.queue.findIndex(matches);
    if (existingIndex >= 0) {
      const [message] = this.queue.splice(existingIndex, 1);
      return Promise.resolve(message as Extract<ServerMessage, { type: T }>);
    }
    return new Promise((resolve, reject) => {
      const waiter: Waiter = {
        matches,
        resolve: (message) => resolve(message as Extract<ServerMessage, { type: T }>),
        reject,
        timer: setTimeout(() => {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          reject(
            new Error(
              `Timed out waiting for ${type}. Queued: ${this.queue.map((item) => item.type).join(', ')}`,
            ),
          );
        }, timeoutMs),
      };
      this.waiters.push(waiter);
    });
  }

  close(): void {
    this.socket.close();
  }

  private deliver(message: ServerMessage): void {
    const index = this.waiters.findIndex((waiter) => waiter.matches(message));
    if (index >= 0) {
      const [waiter] = this.waiters.splice(index, 1);
      if (!waiter) return;
      clearTimeout(waiter.timer);
      waiter.resolve(message);
      return;
    }
    this.queue.push(message);
  }
}

describe('catan websocket server', () => {
  let server: CatanServer;
  let url: string;
  const clients: TestClient[] = [];

  beforeEach(async () => {
    server = createCatanServer({ botDelayMs: 2, heartbeatMs: 60_000 });
    const address = await server.listen(0, '127.0.0.1');
    url = `ws://127.0.0.1:${address.port}/ws`;
  });

  afterEach(async () => {
    for (const client of clients) client.close();
    clients.length = 0;
    await server.close();
  });

  async function connect(): Promise<TestClient> {
    const client = new TestClient(url);
    clients.push(client);
    await client.open();
    return client;
  }

  it('enforces a six-seat capacity and restores the last seat after reconnecting', async () => {
    const host = await connect();
    host.socket.send(JSON.stringify({ type: 'createRoom', name: 'Host', capacity: 7 }));
    expect((await host.waitFor('error')).code).toBe('BAD_MESSAGE');
    host.send({ type: 'createRoom', name: 'Host', capacity: 6, config: { mapId: 'classic' } });
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');
    host.send({ type: 'createRoom', name: 'Host', capacity: 6, config: { mapId: 'lagoon' } });
    const { room } = await host.waitFor('room');
    expect(room.capacity).toBe(6);
    expect(room.config.mapId).toBe('lagoon');
    host.send({
      type: 'updateRoomOptions', config: { mapId: 'highlands' }, boardSeed: 'six-player-island', turnSeconds: 0, bots: [],
    });
    await host.waitFor('room', ({ room }) => room.config.mapId === 'highlands');
    for (let seats = 2; seats <= 5; seats += 1) {
      host.send({ type: 'addBot' });
      expect((await host.waitFor('room', (message) => message.room.players.length === seats)).room.canStart).toBe(false);
    }
    host.send({ type: 'startGame' });
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');

    const guest = await connect();
    const { token, playerId } = await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Guest' });
    const full = (await host.waitFor('room', (message) => message.room.players.length === 6)).room;
    expect(full.canStart).toBe(true);
    expect(new Set(full.players.map((player) => player.color)).size).toBe(6);
    expect(full.players[5]).toMatchObject({ id: playerId, seat: 5 });

    const extra = await connect();
    extra.send({ type: 'joinRoom', roomCode: room.code, name: 'Extra' });
    expect((await extra.waitFor('error')).code).toBe('ROOM_FULL');
    host.send({ type: 'addBot' });
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');

    host.send({ type: 'startGame' });
    const original = (await guest.waitFor('view')).view;
    expect(original.board).toEqual(createBoard(createRng('six-player-island'), 'highlands', 6));
    guest.close();
    await host.waitFor('room', (message) => message.room.players[5]?.connected === false);
    const returned = await connect();
    returned.send({ type: 'auth', token });
    const restored = (await returned.waitFor('view')).view;
    expect(restored.me?.id).toBe(playerId);
    expect(restored.players[5]).toMatchObject({ id: playerId, seat: 5, connected: true });
    expect(restored.board).toEqual(original.board);
  });

  it('runs a room with a bot, rejects illegal commands, reconnects and replays', async () => {
    const host = await connect();
    const hostWelcome = await host.waitFor('welcome');
    expect(hostWelcome.playerId).toMatch(/^p_/);
    expect(hostWelcome.token.length).toBeGreaterThan(20);

    host.send({ type: 'createRoom', name: 'Host' });
    const created = await host.waitFor('room');
    const code = created.room.code;
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(created.room.hostId).toBe(hostWelcome.playerId);
    expect(created.room.canStart).toBe(false);

    const guest = await connect();
    const guestWelcome = await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: code, name: 'Guest', color: 'red' });
    expect((await guest.waitFor('error')).code).toBe('PORTRAIT_TAKEN');
    guest.send({ type: 'joinRoom', roomCode: code.toLowerCase(), name: 'Guest', color: 'purple' });
    const joined = await guest.waitFor('room');
    expect(joined.room.players.map((player) => player.name)).toEqual(['Host', 'Guest']);
    const hostSeesJoin = await host.waitFor('room', (message) => message.room.players.length === 2);
    expect(hostSeesJoin.room.players[1]?.connected).toBe(true);

    host.send({ type: 'addBot' });
    const withBot = await host.waitFor('room', (message) => message.room.players.length === 3);
    expect(withBot.room.players[2]?.isBot).toBe(true);
    expect(withBot.room.canStart).toBe(true);

    host.send({ type: 'startGame' });
    const playing = await host.waitFor('room', (message) => message.room.status === 'playing');
    expect(playing.room.startedAt).toBeTruthy();
    const hostViewMessage = await host.waitFor('view');
    const guestViewMessage = await guest.waitFor('view');
    expect(hostViewMessage.view.viewerId).toBe(hostWelcome.playerId);
    expect(guestViewMessage.view.viewerId).toBe(guestWelcome.playerId);
    expect(guestViewMessage.view.players.map((player) => player.color)).toEqual(['red', 'purple', 'blue']);
    expect(Object.keys(hostViewMessage.view.board.hexes)).toHaveLength(19);
    expect(hostViewMessage.view.me).not.toBeNull();
    expect(hostViewMessage.view.players).toHaveLength(3);
    expect(guestViewMessage.view.me?.resources).toBeDefined();
    expect(hostViewMessage.view.phase.kind).toBe('setup');

    const serializedHostView = JSON.stringify(hostViewMessage.view);
    expect(serializedHostView).not.toContain('"seed"');
    expect(serializedHostView).not.toContain('"rng"');
    expect(serializedHostView).not.toContain('"devDeck"');
    expect(serializedHostView).not.toContain('"bank"');
    expect(serializedHostView).not.toContain('"devCardsRemaining"');
    expect(guestViewMessage.view.players.every((player) => !('resources' in player))).toBe(true);

    host.send({ type: 'command', commandId: 'illegal-1', command: { type: 'rollDice' } });
    const rejected = await host.waitFor('commandRejected');
    expect(rejected.commandId).toBe('illegal-1');
    expect(rejected.error.code).toBe('NOT_YOUR_TURN');

    let commandCounter = 0;
    async function playSetupTurn(client: TestClient, currentView?: GameView): Promise<void> {
      const settlementView =
        currentView ??
        (
          await client.waitFor(
            'view',
            (message) =>
              message.view.phase.kind === 'setup' &&
              message.view.phase.step === 'settlement' &&
              message.view.legal.setup.settlements.length > 0,
          )
        ).view;
      const vertexId = settlementView.legal.setup.settlements[0];
      expect(vertexId).toBeTruthy();
      commandCounter += 1;
      client.send({
        type: 'command',
        commandId: `setup-${commandCounter}`,
        command: { type: 'placeSetupSettlement', vertexId: vertexId as string },
      });
      const roadView = await client.waitFor(
        'view',
        (message) =>
          message.view.phase.kind === 'setup' &&
          message.view.phase.step === 'road' &&
          message.view.legal.setup.roads.length > 0,
      );
      const edgeId = roadView.view.legal.setup.roads[0];
      expect(edgeId).toBeTruthy();
      commandCounter += 1;
      client.send({
        type: 'command',
        commandId: `setup-${commandCounter}`,
        command: { type: 'placeSetupRoad', edgeId: edgeId as string },
      });
    }

    await playSetupTurn(host, hostViewMessage.view);
    await playSetupTurn(guest);
    await playSetupTurn(guest);
    await playSetupTurn(host);

    const turnView = await host.waitFor(
      'view',
      (message) => message.view.phase.kind === 'turn' && message.view.turn.playerId === hostWelcome.playerId,
      8000,
    );
    expect(turnView.view.turnNumber).toBe(1);

    host.send({ type: 'requestReplay' });
    const replayError = await host.waitFor('error');
    expect(replayError.code).toBe('GAME_IN_PROGRESS');

    const lastSeq = turnView.view.seq;
    const resourcesBeforeDisconnect = turnView.view.me?.resources;
    const devCardsBeforeDisconnect = turnView.view.me?.devCards;
    host.close();
    await guest.waitFor(
      'room',
      (message) => message.room.players[0]?.connected === false,
    );

    const resumed = await connect();
    resumed.send({ type: 'auth', token: hostWelcome.token });
    const resumedWelcome = await resumed.waitFor(
      'welcome',
      (message) => message.playerId === hostWelcome.playerId,
    );
    expect(resumedWelcome.token).toBe(hostWelcome.token);
    const resumedRoom = await resumed.waitFor(
      'room',
      (message) => message.room.code === code && message.room.status === 'playing',
    );
    expect(resumedRoom.room.players[0]?.connected).toBe(true);
    const resumedView = await resumed.waitFor('view');
    expect(resumedView.view.viewerId).toBe(hostWelcome.playerId);
    expect(resumedView.view.seq).toBeGreaterThanOrEqual(lastSeq);
    expect(resumedView.view.me?.resources).toEqual(resourcesBeforeDisconnect);
    expect(resumedView.view.me?.devCards).toEqual(devCardsBeforeDisconnect);

    resumed.send({ type: 'command', commandId: 'roll-1', command: { type: 'rollDice' } });
    const rolled = await resumed.waitFor(
      'view',
      (message) => message.view.turn.hasRolled || message.view.phase.kind === 'discard',
    );
    expect(rolled.view.turn.playerId).toBe(hostWelcome.playerId);
  }, 20_000);

  it('renames seated players and spectators in the lobby without moving them', async () => {
    const host = await connect();
    await host.waitFor('welcome');
    host.send({ type: 'createRoom', name: 'Host' });
    const { room } = await host.waitFor('room');
    const guest = await connect();
    const guestWelcome = await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'paid-rascal', color: 'purple' });
    await host.waitFor('room', (message) => message.room.players.length === 2);

    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Mira' });
    const renamed = await host.waitFor('room', (message) => message.room.players[1]?.name === 'Mira');
    expect(renamed.room.players).toHaveLength(2);
    expect(renamed.room.players[1]).toMatchObject({ id: guestWelcome.playerId, color: 'purple' });

    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Mira', spectate: true });
    await host.waitFor('room', (message) => message.room.spectators?.length === 1);
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Lookout' });
    const watching = await host.waitFor('room', (message) => message.room.spectators?.[0]?.name === 'Lookout');
    expect(watching.room.players).toHaveLength(1);
  });

  it('keeps a fresh rename when a role switch still carries the old name', async () => {
    const host = await connect();
    host.send({ type: 'createRoom', name: 'Host' });
    const { room } = await host.waitFor('room');
    const guest = await connect();
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'paid-rascal', color: 'purple' });
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Mira' });
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'paid-rascal', spectate: true });
    const watching = await host.waitFor('room', (message) => message.room.spectators?.length === 1);
    expect(watching.room.spectators?.[0]?.name).toBe('Mira');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Lookout' });
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Mira', color: 'purple', spectate: false });
    const seated = await host.waitFor('room', (message) => message.room.players.length === 2 && message.room.players[1]?.name !== 'paid-rascal' && message.room.players[1]?.name !== 'Mira');
    expect(seated.room.players[1]?.name).toBe('Lookout');
  });

  it('rejects a seated rename that arrives after the game starts', async () => {
    const host = await connect();
    host.send({ type: 'createRoom', name: 'Host' });
    const { room } = await host.waitFor('room');
    const guest = await connect();
    const { playerId } = await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Guest', color: 'purple' });
    await host.waitFor('room', (message) => message.room.players.length === 2);
    host.send({ type: 'addBot' });
    await host.waitFor('room', (message) => message.room.players.length === 3);
    host.send({ type: 'startGame' });
    await guest.waitFor('view');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Mira' });
    expect((await guest.waitFor('error')).code).toBe('GAME_IN_PROGRESS');

    // The room and the match still agree after the next room update.
    const late = await connect();
    late.send({ type: 'joinRoom', roomCode: room.code, name: 'Late' });
    const current = await late.waitFor('room');
    const { view } = await late.waitFor('view');
    expect(current.room.players.find((player) => player.id === playerId)?.name).toBe('Guest');
    expect(view.players.find((player) => player.id === playerId)?.name).toBe('Guest');
  });

  it('seats late arrivals as spectators and restores players to their seats', async () => {
    const host = await connect();
    const hostWelcome = await host.waitFor('welcome');
    host.send({ type: 'createRoom', name: 'Host' });
    const { room } = await host.waitFor('room');

    // Choosing to watch in the lobby leaves the seat open, and a watcher can take one later.
    const watcher = await connect();
    const watcherWelcome = await watcher.waitFor('welcome');
    watcher.send({ type: 'joinRoom', roomCode: room.code, name: 'Watcher', spectate: true });
    const watching = await host.waitFor('room', (message) => (message.room.spectators?.length ?? 0) === 1);
    expect(watching.room.players).toHaveLength(1);
    expect(watching.room.spectators?.[0]).toMatchObject({ id: watcherWelcome.playerId, name: 'Watcher', connected: true });
    watcher.send({ type: 'joinRoom', roomCode: room.code, name: 'Watcher', color: 'purple', spectate: false });
    const seated = await host.waitFor('room', (message) => message.room.players.length === 2);
    expect(seated.room.spectators).toEqual([]);
    watcher.send({ type: 'joinRoom', roomCode: room.code, name: 'Watcher', spectate: true });
    await host.waitFor('room', (message) => message.room.players.length === 1 && message.room.spectators?.length === 1);
    host.send({ type: 'joinRoom', roomCode: room.code, name: 'Host', spectate: true });
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');

    const guest = await connect();
    const guestWelcome = await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: room.code, name: 'Guest' });
    await host.waitFor('room', (message) => message.room.players.length === 2);
    host.send({ type: 'addBot' });
    await host.waitFor('room', (message) => message.room.players.length === 3);
    host.send({ type: 'startGame' });
    const hostView = (await host.waitFor('view')).view;
    expect(hostView.me).not.toBeNull();

    const watcherView = await watcher.waitFor('view');
    expect(watcherView.view.viewerId).toBeNull();
    expect(watcherView.view.me).toBeNull();
    expect(watcherView.view.legal.commands).toEqual([]);
    expect(watcherView.view.players.map((player) => player.id)).not.toContain(watcherWelcome.playerId);
    expect(watcherView.pause?.vote).toBeUndefined();
    expect(watcherView.view.board).toEqual(hostView.board);

    // Opening the link after the start makes a newcomer a spectator instead of failing.
    const late = await connect();
    const lateWelcome = await late.waitFor('welcome');
    late.send({ type: 'joinRoom', roomCode: room.code, name: 'Late' });
    const lateRoom = await late.waitFor('room', (message) => message.room.spectators?.some((spectator) => spectator.id === lateWelcome.playerId) ?? false);
    expect(lateRoom.room.players.map((player) => player.id)).not.toContain(lateWelcome.playerId);
    expect((await late.waitFor('view')).view.me).toBeNull();
    late.send({ type: 'command', commandId: 'spectator-1', command: { type: 'rollDice' } });
    expect((await late.waitFor('error')).message).toMatch(/Spectators cannot make moves/);
    late.send({ type: 'pauseVote', paused: true, vote: true });
    expect((await late.waitFor('error')).code).toBe('INVALID_STATE');
    late.send({ type: 'joinRoom', roomCode: room.code, name: 'Late', spectate: false });
    expect((await late.waitFor('error')).code).toBe('GAME_IN_PROGRESS');

    // A seated player who drops and comes back with their token gets the same seat and hand.
    guest.close();
    await host.waitFor('room', (message) => message.room.players[1]?.connected === false);
    const returned = await connect();
    returned.send({ type: 'auth', token: guestWelcome.token });
    const restoredRoom = await returned.waitFor('room', (message) => message.room.players[1]?.connected === true);
    expect(restoredRoom.room.spectators?.map((spectator) => spectator.id)).not.toContain(guestWelcome.playerId);
    const restored = (await returned.waitFor('view')).view;
    expect(restored.viewerId).toBe(guestWelcome.playerId);
    expect(restored.me?.id).toBe(guestWelcome.playerId);
    expect(restored.players[1]).toMatchObject({ id: guestWelcome.playerId, seat: 1, connected: true });

    // A spectator who reconnects keeps watching.
    watcher.close();
    await host.waitFor('room', (message) => message.room.spectators?.find((spectator) => spectator.id === watcherWelcome.playerId)?.connected === false);
    const watcherBack = await connect();
    watcherBack.send({ type: 'auth', token: watcherWelcome.token });
    expect((await watcherBack.waitFor('welcome', (message) => message.playerId === watcherWelcome.playerId)).roomCode).toBe(room.code);
    expect((await watcherBack.waitFor('view')).view.me).toBeNull();

    // Spectators may leave mid-game; players may not.
    late.send({ type: 'leaveRoom' });
    await late.waitFor('leftRoom');
    const afterLeave = await host.waitFor('room', (message) => !message.room.spectators?.some((spectator) => spectator.id === lateWelcome.playerId));
    expect(afterLeave.room.spectators).toHaveLength(1);
    expect(hostWelcome.playerId).toBe(afterLeave.room.hostId);
  }, 15_000);

  it('compresses frames when the client offers permessage-deflate', async () => {
    const client = await connect();
    await client.waitFor('welcome');
    expect(client.socket.extensions).toContain('permessage-deflate');

    const plain = createCatanServer({ heartbeatMs: 60_000, compression: false });
    const address = await plain.listen(0, '127.0.0.1');
    const uncompressed = new TestClient(`ws://127.0.0.1:${address.port}/ws`);
    try {
      await uncompressed.open();
      await uncompressed.waitFor('welcome');
      expect(uncompressed.socket.extensions).toBe('');
    } finally {
      uncompressed.close();
      await plain.close();
    }
  });

  it('rejects unknown rooms and full rooms', async () => {
    const first = await connect();
    await first.waitFor('welcome');
    first.send({ type: 'joinRoom', roomCode: 'ZZZZZ', name: 'Nope' });
    const missing = await first.waitFor('error');
    expect(missing.code).toBe('ROOM_NOT_FOUND');

    first.send({ type: 'createRoom', name: 'Host' });
    const created = await first.waitFor('room');
    const code = created.room.code;
    first.send({ type: 'addBot' });
    first.send({ type: 'addBot' });
    first.send({ type: 'addBot' });
    await first.waitFor('room', (message) => message.room.players.length === 4);

    const extra = await connect();
    await extra.waitFor('welcome');
    extra.send({ type: 'joinRoom', roomCode: code, name: 'Extra' });
    const full = await extra.waitFor('error');
    expect(full.code).toBe('ROOM_FULL');
  }, 10_000);

  it('only lets the host start or rematch', async () => {
    const host = await connect();
    await host.waitFor('welcome');
    host.send({ type: 'createRoom', name: 'Host' });
    const created = await host.waitFor('room');
    const code = created.room.code;

    const guest = await connect();
    await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: code, name: 'Guest' });
    await guest.waitFor('room');
    await host.waitFor('room', (message) => message.room.players.length === 2);

    guest.send({ type: 'addBot' });
    const notHost = await guest.waitFor('error');
    expect(notHost.code).toBe('NOT_HOST');

    host.send({ type: 'startGame' });
    const invalid = await host.waitFor('error');
    expect(invalid.code).toBe('INVALID_STATE');
  }, 10_000);

  it('enforces host-only options and advances an expired turn on the server', async () => {
    const host = await connect();
    const { playerId } = await host.waitFor('welcome');
    host.send({ type: 'createRoom', name: 'Host' });
    const { room: { code } } = await host.waitFor('room');

    const guest = await connect();
    await guest.waitFor('welcome');
    guest.send({ type: 'joinRoom', roomCode: code, name: 'Guest' });
    await guest.waitFor('room');

    host.send({ type: 'addBot' });
    const { room } = await host.waitFor('room', ({ room }) => room.canStart);
    const bot = room.players.find((player) => player.isBot);
    if (!bot) throw new Error('Expected a bot');
    const options = {
      type: 'updateRoomOptions',
      config: { victoryPoints: 8, hideBankCounts: false, mapId: 'peninsula' },
      boardSeed: 'shared-island',
      turnSeconds: 1,
      rollSeconds: 1,
      robberSeconds: 2,
      bots: [{ playerId: bot.id, name: 'Sage' }],
    } satisfies ClientMessage;

    guest.send(options);
    expect((await guest.waitFor('error')).code).toBe('NOT_HOST');
    host.send({ ...options, config: { victoryPoints: 21 } });
    expect((await host.waitFor('error')).code).toBe('BAD_MESSAGE');
    host.send({ ...options, config: { mapId: 'expanded' } });
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');
    host.send(options);
    const updated = await guest.waitFor('room', ({ room }) => room.config.victoryPoints === 8);
    expect(updated.room.players.find((player) => player.id === bot.id)?.name).toBe('Sage');
    expect(updated.room).toMatchObject({ turnSeconds: 1, rollSeconds: 1, robberSeconds: 2 });

    host.send({ type: 'startGame' });
    const initial = await host.waitFor('view');
    expect(initial.turnDeadline).toBeNull();
    expect(initial.view.board).toEqual(createBoard(createRng('shared-island'), 'peninsula'));
    expect((await guest.waitFor('view')).view.board).toEqual(initial.view.board);
    expect(initial.view.bank?.wood).toBe(19);
    expect(initial.view.devCardsRemaining).toBe(25);
    expect(initial.view).not.toHaveProperty('devDeck');
    host.send(options);
    expect((await host.waitFor('error')).code).toBe('INVALID_STATE');

    for (const [index, client] of [host, guest, guest, host].entries()) {
      const { view: settlement } = index === 0 ? initial : await client.waitFor('view', ({ view }) => view.legal.setup.settlements.length > 0);
      client.send({ type: 'command', commandId: `settlement-${index}`, command: { type: 'placeSetupSettlement', vertexId: settlement.legal.setup.settlements[0]! } });
      const { view: road } = await client.waitFor('view', ({ view }) => view.legal.setup.roads.length > 0);
      client.send({ type: 'command', commandId: `road-${index}`, command: { type: 'placeSetupRoad', edgeId: road.legal.setup.roads[0]! } });
    }

    const first = await guest.waitFor('view', ({ view }) => view.turnNumber === 1);
    expect(first.view.turn.playerId).toBe(playerId);
    expect(first.view.config.victoryPoints).toBe(8);
    expect(first.turnDeadline).toEqual(expect.any(Number));
    const next = await guest.waitFor('view', ({ view }) => view.turnNumber === 2);
    expect(next.view.turn.playerId).toBe(next.view.viewerId);
    expect(next.view.log.some((event) => event.type === 'diceRolled' && event.playerId === playerId)).toBe(true);
    expect(next.turnDeadline).toBeGreaterThan(first.turnDeadline!);
  });
});
