import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import * as engine from '@catan/game-engine';
import type { ClientMessage, ServerMessage } from '@catan/protocol';
import { RoomManager, VIEW_LOG_LIMIT, type Session } from '../src/roomManager';

describe('multiplayer bot trade window', () => {
  let manager: RoomManager;
  let session: Session;
  let messages: ServerMessage[];
  let commandId: number;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const createGame = engine.createGame;
    vi.spyOn(engine, 'createGame').mockImplementation((options) =>
      createGame({ ...options, seed: 'multiplayer-bot-timing' }));
    manager = new RoomManager();
    messages = [];
    commandId = 0;
    session = manager.connect({
      readyState: WebSocket.OPEN,
      send: (data: string) => { messages.push(JSON.parse(data) as ServerMessage); },
    } as unknown as WebSocket);
  });

  afterEach(() => {
    manager.dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function send(message: ClientMessage): void {
    manager.handleRaw(session, JSON.stringify(message));
    expect(messages.filter((message) => message.type === 'commandRejected' || message.type === 'error')).toEqual([]);
  }

  function command(command: engine.GameCommand): void {
    send({ type: 'command', commandId: `human-${++commandId}`, command });
  }

  function view(): engine.GameView {
    const message = [...messages].reverse().find((message) => message.type === 'view');
    if (message?.type !== 'view') throw new Error('Expected a game view');
    return message.view;
  }

  async function startGame(turnSeconds = 0): Promise<void> {
    send({ type: 'createRoom', name: 'Host' });
    send({ type: 'addBot' });
    send({ type: 'addBot' });
    send({ type: 'updateRoomOptions', config: {}, boardSeed: 'bot-timing-board', turnSeconds, bots: [] });
    send({ type: 'startGame' });
    for (let step = 0; step < 40 && view().phase.kind === 'setup'; step += 1) {
      const next = view().legal.commands[0];
      if (next) command(next);
      else await vi.advanceTimersByTimeAsync(450);
    }
    expect(view().phase.kind).toBe('turn');
    expect(view().turn.playerId).toBe(session.playerId);
    command({ type: 'rollDice' });
    while (view().phase.kind !== 'turn') {
      const next = view().legal.commands[0];
      if (!next) throw new Error('Expected a human robber command');
      command(next);
    }
    command({ type: 'endTurn' });
  }

  async function waitForTradeWindow(): Promise<number> {
    for (let step = 0; step < 20; step += 1) {
      await vi.advanceTimersByTimeAsync(450);
      if (view().phase.kind === 'turn' && view().turn.hasRolled) return Date.now();
    }
    throw new Error('Bot did not reach its trade window');
  }

  it('keeps each bot turn open for 15 seconds after rolling', async () => {
    await startGame();
    for (const turnNumber of [2, 3]) {
      const started = await waitForTradeWindow();
      await vi.advanceTimersByTimeAsync(14_999);
      expect(view().turnNumber).toBe(turnNumber);
      await vi.advanceTimersByTimeAsync(1);
      expect(Date.now() - started).toBe(15_000);
      expect(view().turnNumber).toBe(turnNumber + 1);
    }
    expect(view().turn.playerId).toBe(session.playerId);
  });

  it('responds to human trade offers without restarting the 15-second window', async () => {
    await startGame();
    for (const turnNumber of [2, 3]) {
      const started = await waitForTradeWindow();
      await vi.advanceTimersByTimeAsync(5_000);
      const give = engine.RESOURCES.find((resource) => view().me!.resources[resource] > 0)!;
      const receive = engine.RESOURCES.find((resource) => resource !== give)!;
      command({
        type: 'offerTrade',
        offer: { ...engine.emptyResources(), [give]: 1 },
        request: { ...engine.emptyResources(), [receive]: 1 },
      });
      const offerId = view().trades[0]!.id;
      const botId = view().turn.playerId;
      await vi.advanceTimersByTimeAsync(450);
      expect(view().log.some((event) =>
        (event.type === 'tradeAccepted' || event.type === 'tradeDeclined') && event.playerId === botId,
      )).toBe(true);
      if (view().trades[0]?.responses[botId] === 'accepted') {
        // Acceptance waits for the proposer to pick a partner before any cards move.
        command({ type: 'confirmTrade', offerId, partnerId: botId });
        expect(view().trades).toEqual([]);
        expect(view().log.some((event) => event.type === 'tradeCompleted' && event.playerId === botId)).toBe(true);
      } else if (view().trades.length) {
        command({ type: 'cancelTrade', offerId });
      }
      await vi.advanceTimersByTimeAsync(started + 14_999 - Date.now());
      expect(view().turnNumber).toBe(turnNumber);
      await vi.advanceTimersByTimeAsync(1);
      expect(view().turnNumber).toBe(turnNumber + 1);
    }
  });

  it('has a bot answer several open offers, one with any card, and replays the game', async () => {
    await startGame();
    await waitForTradeWindow();
    const botId = view().turn.playerId;
    const none = engine.emptyResources();
    const give = engine.RESOURCES.find((resource) => view().me!.resources[resource] > 0)!;
    const wanted = engine.RESOURCES.filter((resource) => resource !== give);
    const turnNumber = view().turnNumber;
    command({ type: 'offerTrade', offer: { ...none, [give]: 1 }, request: { ...none, [wanted[0]!]: 1 } });
    command({ type: 'offerTrade', offer: { ...none, [give]: 1 }, request: { ...none, [wanted[1]!]: 1 } });
    command({ type: 'offerTrade', offer: { ...none, [give]: 1 }, request: none, any: { side: 'request', count: 1 } });
    const ids = view().trades.map(({ id }) => id);
    expect(ids).toHaveLength(engine.MAX_OPEN_TRADES);
    await vi.advanceTimersByTimeAsync(450 * 4);
    const answered = view().log.filter((event) => event.playerId === botId &&
      (event.type === 'tradeAccepted' || event.type === 'tradeDeclined')).map((event) => event.data?.tradeId);
    expect(ids.every((id) => answered.includes(id))).toBe(true);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(view().turnNumber).toBeGreaterThan(turnNumber);
    expect(view().trades).toEqual([]);

    const room = [...manager['rooms'].values()][0]!;
    const { seed, config, players } = room.game!;
    const replayed = engine.replayCommands(engine.createReplayGame({
      gameId: room.game!.gameId, seed, boardSeed: 'bot-timing-board', config,
      players: players.map(({ id, name, color, isBot }) => ({ id, name, color, isBot })),
    }), room.commands);
    expect(replayed.error).toBeNull();
    expect(replayed.state.players.map(({ resources }) => resources)).toEqual(room.game!.players.map(({ resources }) => resources));
  });

  it('enforces a shorter turn deadline with the same time remaining after a pause', async () => {
    await startGame(2);
    await waitForTradeWindow();
    const message = [...messages].reverse().find((message) => message.type === 'view');
    if (message?.type !== 'view' || typeof message.turnDeadline !== 'number') throw new Error('Expected a turn deadline');
    const remainingTurnMs = message.turnDeadline - Date.now();
    const seq = view().seq;
    send({ type: 'pauseVote', paused: true, vote: true });
    expect(messages.at(-1)).toMatchObject({ type: 'view', pause: { paused: true, remainingTurnMs }, turnDeadline: null });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(view().seq).toBe(seq);
    expect(vi.getTimerCount()).toBe(0);

    send({ type: 'pauseVote', paused: false, vote: true });
    expect(messages.at(-1)).toMatchObject({ type: 'view', pause: { paused: false }, turnDeadline: Date.now() + remainingTurnMs });
    await vi.advanceTimersByTimeAsync(remainingTurnMs - 1);
    expect(view().turnNumber).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(view().turnNumber).toBe(3);
  });

  function deadline(): number {
    const message = [...messages].reverse().find((message) => message.type === 'view');
    if (message?.type !== 'view' || typeof message.turnDeadline !== 'number') throw new Error('Expected a deadline');
    return message.turnDeadline;
  }

  it('rolls for an idle player, then gives them a full turn', async () => {
    await startGame(60);
    for (let step = 0; step < 200 && view().turn.playerId !== session.playerId; step += 1) {
      const forced = view().phase.kind !== 'turn' && view().legal.commands[0];
      if (forced) command(forced);
      else await vi.advanceTimersByTimeAsync(450);
    }
    const { turnNumber } = view();
    expect(view().turn.hasRolled).toBe(false);
    const rollDeadline = deadline();
    expect(rollDeadline - Date.now()).toBeGreaterThan(14_000);
    expect(rollDeadline - Date.now()).toBeLessThanOrEqual(15_000);

    await vi.advanceTimersByTimeAsync(rollDeadline - Date.now());
    expect(view()).toMatchObject({ turnNumber, turn: { hasRolled: true } });
    for (let step = 0; step < 3 && view().phase.kind !== 'turn'; step += 1) {
      await vi.advanceTimersByTimeAsync(deadline() - Date.now());
    }
    expect(view()).toMatchObject({ turnNumber, phase: { kind: 'turn' } });
    expect(deadline() - Date.now()).toBe(60_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(view().turnNumber).toBe(turnNumber + 1);
  });

  it('adds ten seconds when a trade completes', async () => {
    await startGame(60);
    for (let turn = 0; turn < 30; turn += 1) {
      for (let step = 0; step < 200 && view().turn.playerId !== session.playerId; step += 1) {
        const forced = view().phase.kind !== 'turn' && view().legal.commands[0];
        if (forced) command(forced);
        else await vi.advanceTimersByTimeAsync(450);
      }
      command({ type: 'rollDice' });
      for (let step = 0; step < 20 && view().phase.kind !== 'turn'; step += 1) {
        const forced = view().legal.commands[0];
        if (forced) command(forced);
        else await vi.advanceTimersByTimeAsync(450);
      }
      const trade = view().legal.commands.find((entry) => entry.type === 'maritimeTrade');
      if (trade) {
        const before = deadline();
        command(trade);
        expect(deadline()).toBe(before + 10_000);
        return;
      }
      command({ type: 'endTurn' });
    }
    throw new Error('Expected a bank trade');
  });

  it('preserves the remaining bot trade window', async () => {
    await startGame();
    await waitForTradeWindow();
    await vi.advanceTimersByTimeAsync(5000);
    send({ type: 'pauseVote', paused: true, vote: true });
    const seq = view().seq;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(view().seq).toBe(seq);
    send({ type: 'pauseVote', paused: false, vote: true });
    await vi.advanceTimersByTimeAsync(9999);
    expect(view().turnNumber).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(view().turnNumber).toBe(3);
  });

  it('clears a waiting bot timer when disposed', async () => {
    await startGame();
    await waitForTradeWindow();
    await vi.advanceTimersByTimeAsync(5_000);
    manager.dispose();
    const count = messages.length;
    await vi.advanceTimersByTimeAsync(15_000);
    expect(messages).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('multiplayer pause votes', () => {
  let manager: RoomManager;

  beforeEach(() => { manager = new RoomManager(); });
  afterEach(() => manager.dispose());

  function connect() {
    const messages: ServerMessage[] = [];
    const session = manager.connect({
      readyState: WebSocket.OPEN,
      send: (data: string) => { messages.push(JSON.parse(data) as ServerMessage); },
      close: () => {},
    } as unknown as WebSocket);
    return {
      session,
      messages,
      send: (message: ClientMessage) => manager.handleRaw(session, JSON.stringify(message)),
      snapshot: () => {
        const message = [...messages].reverse().find((message) => message.type === 'view');
        if (!message) throw new Error('Expected a game view');
        return message;
      },
    };
  }

  it('counts unique human seats, keeps votes across reconnect, and blocks gameplay until the resume vote passes', () => {
    const host = connect();
    const guest = connect();
    const third = connect();
    const pause = { type: 'pauseVote', paused: true, vote: true } as const;
    const resume = { ...pause, paused: false };
    host.send({ type: 'createRoom', name: 'Host' });
    host.send(pause);
    expect(host.messages.at(-1)).toMatchObject({ type: 'error', code: 'INVALID_STATE' });
    const roomCode = host.session.roomCode!;
    guest.send({ type: 'joinRoom', roomCode, name: 'Guest' });
    third.send({ type: 'joinRoom', roomCode, name: 'Third' });
    host.send({ type: 'addBot' });
    host.send({ type: 'startGame' });

    host.send(pause);
    host.send(pause);
    expect(guest.snapshot().pause).toMatchObject({ paused: false, vote: { count: 1, required: 2, voted: false } });
    host.send({ ...pause, vote: false });
    expect(guest.snapshot().pause?.vote?.count).toBe(0);
    host.send(pause);

    const settlement = host.snapshot().view.legal.commands[0]!;
    host.send({ type: 'command', commandId: 'settlement', command: settlement });
    const { seq, legal } = host.snapshot().view;
    const road = { type: 'command', commandId: 'road', command: legal.commands[0]! } as const;
    guest.send(pause);
    expect(host.snapshot().pause).toEqual({
      paused: true, remainingTurnMs: null, vote: { count: 0, required: 2, voted: false },
    });
    host.send(road);
    expect(host.messages.at(-1)).toMatchObject({ type: 'error', message: 'The game is paused.' });
    expect(host.snapshot().view.seq).toBe(seq);

    guest.send(resume);
    manager.disconnect(guest.session);
    expect(host.snapshot().pause?.vote).toEqual({ count: 1, required: 2, voted: false });
    const reconnected = connect();
    reconnected.send({ type: 'auth', token: guest.session.token });
    expect(reconnected.snapshot().pause?.vote).toEqual({ count: 1, required: 2, voted: true });
    reconnected.send(resume);
    expect(host.snapshot().pause?.paused).toBe(true);
    host.send(resume);
    expect(third.snapshot().pause).toMatchObject({ paused: false, vote: { count: 0, required: 2 } });
    host.send(road);
    expect(host.snapshot().view.seq).toBeGreaterThan(seq);
  });
});

describe('multiplayer update size', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends a bounded log tail and skips unchanged room broadcasts', async () => {
    vi.useFakeTimers();
    const manager = new RoomManager({ botDelayMs: 1 });
    const messages: ServerMessage[] = [];
    const session = manager.connect({
      readyState: WebSocket.OPEN,
      send: (data: string) => { messages.push(JSON.parse(data) as ServerMessage); },
    } as unknown as WebSocket);
    const send = (message: ClientMessage) => manager.handleRaw(session, JSON.stringify(message));
    send({ type: 'createRoom', name: 'Host' });
    send({ type: 'addBot' });
    send({ type: 'addBot' });
    send({ type: 'startGame' });
    const views = () => messages.filter((message) => message.type === 'view');
    let latest = views().at(-1)?.view;
    for (let step = 0; step < 2000 && latest && (latest.log.at(-1)?.seq ?? 0) < VIEW_LOG_LIMIT * 2; step += 1) {
      // Let the shared bot policy play the human seat too.
      const state = (manager as unknown as { rooms: Map<string, { game: engine.GameState }> }).rooms.values().next().value!.game;
      const next = engine.chooseBotCommand(state, session.playerId);
      if (next && engine.applyCommand(state, session.playerId, next).ok) send({ type: 'command', commandId: `human-${step}`, command: next });
      else await vi.advanceTimersByTimeAsync(20_000);
      latest = views().at(-1)?.view;
    }
    expect(latest!.log.at(-1)!.seq).toBeGreaterThanOrEqual(VIEW_LOG_LIMIT * 2);
    for (const { view } of views()) {
      expect(view.log.length).toBeLessThanOrEqual(VIEW_LOG_LIMIT);
      if (view.log.length) expect(view.log.at(-1)?.seq).toBe(view.seq);
    }
    const rooms = messages.filter((message) => message.type === 'room');
    expect(rooms.length).toBeLessThan(10);
    expect(views().length).toBeGreaterThan(rooms.length * 10);
    manager.dispose();
  });
});
