import type { Page, WebSocketRoute } from '@playwright/test';
import { applyCommand, createGame, MAX_OPEN_TRADES, toView, type GameState } from '../packages/game-engine/src/index';
import type { PauseView } from '../packages/protocol/src/index';

// Drive the real remote session with deterministic engine state, without test hooks in the app.
export function fixtureGame(): GameState {
  const state = createGame({
    gameId: 'browser-fixture', seed: 'browser-fixture', config: { hideBankCounts: false, maxOpenTrades: MAX_OPEN_TRADES, anyCardTrades: true },
    players: [
      { id: 'human', name: 'Player', color: 'red' },
      { id: 'ada', name: 'Ada', color: 'teal', isBot: true },
      { id: 'boris', name: 'Boris', color: 'purple', isBot: true },
    ],
  });
  state.turnNumber = 1;
  state.turn = { playerId: 'human', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

export async function serveGame(page: Page, initial: GameState, viewerId = 'human') {
  let state = initial;
  let pause: PauseView | undefined;
  let socket: WebSocketRoute;
  let connected = false;
  const sendView = () => socket.send(JSON.stringify({ type: 'view', view: toView(state, viewerId), pause }));
  const greet = () => {
    socket.send(JSON.stringify({ type: 'welcome', protocolVersion: 1, token: 'browser-fixture-token',
      playerId: viewerId, name: 'Player', roomCode: 'TESTS' }));
    socket.send(JSON.stringify({ type: 'room', room: {
      code: 'TESTS', status: 'playing', hostId: 'human', players: [], config: {}, boardSeed: '',
      turnSeconds: 0, canStart: false, createdAt: 0, startedAt: 0,
    } }));
    sendView();
  };
  await page.routeWebSocket('**/ws', (route) => {
    socket = route;
    connected = true;
    route.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      // A returning browser proves who it is before the server sends its table again.
      if (message.type === 'auth') greet();
      if (message.type !== 'command') return;
      const result = applyCommand(state, viewerId, message.command);
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
      state = result.state;
      sendView();
    });
    greet();
  });
  await page.goto('/online');
  return {
    state: () => state,
    update(next: GameState) { state = next; if (connected) sendView(); },
    updatePause(next: PauseView) { pause = next; if (connected) sendView(); },
    disconnect() { connected = false; socket.close(); },
  };
}
