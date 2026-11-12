import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import * as engine from '@catan/game-engine';
import type { ClientMessage, ServerMessage } from '@catan/protocol';
import { RoomManager, type Session } from '../src/roomManager';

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
      const offerId = view().trade!.id;
      const botId = view().turn.playerId;
      await vi.advanceTimersByTimeAsync(450);
      expect(view().log.some((event) =>
        (event.type === 'tradeAccepted' || event.type === 'tradeDeclined') && event.playerId === botId,
      )).toBe(true);
      if (view().trade) command({ type: 'cancelTrade', offerId });
      await vi.advanceTimersByTimeAsync(started + 14_999 - Date.now());
      expect(view().turnNumber).toBe(turnNumber);
      await vi.advanceTimersByTimeAsync(1);
      expect(view().turnNumber).toBe(turnNumber + 1);
    }
  });

  it('still enforces a shorter configured turn deadline', async () => {
    await startGame(2);
    await waitForTradeWindow();
    const message = [...messages].reverse().find((message) => message.type === 'view');
    if (message?.type !== 'view' || typeof message.turnDeadline !== 'number') throw new Error('Expected a turn deadline');
    await vi.advanceTimersByTimeAsync(message.turnDeadline - Date.now());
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
