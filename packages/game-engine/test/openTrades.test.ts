import { describe, expect, it } from 'vitest';
import {
  applyCommand, chooseBotCommand, createGame, createReplayGame, emptyResources, expiredTurnMove, getLegalCommands, MAX_OPEN_TRADES,
  nextBotActor, RESOURCES, replayCommands, stateHash, toView,
  type CommandEnvelope, type GameCommand, type GameConfig, type GameState, type Resource, type ResourceMap,
} from '../src';

const cards = (part: Partial<ResourceMap>): ResourceMap => ({ ...emptyResources(), ...part });

function makeGame(config: Partial<GameConfig> = {}): GameState {
  const state = createGame({
    gameId: 'open-trades', seed: 'open-trades',
    config: { closeDeclinedTrades: true, allowOffersToActiveBot: true, maxOpenTrades: MAX_OPEN_TRADES, ...config },
    players: ['p0', 'p1', 'p2', 'p3'].map((id) => ({ id, name: id.toUpperCase(), color: 'red' as const })),
  });
  state.turnNumber = 2;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

function give(state: GameState, playerId: string, hand: Partial<ResourceMap>): void {
  const player = state.players.find(({ id }) => id === playerId)!;
  for (const resource of RESOURCES) {
    player.resources[resource] += hand[resource] ?? 0;
    state.bank[resource] -= hand[resource] ?? 0;
  }
}

function run(state: GameState, actorId: string, command: GameCommand): GameState {
  const result = applyCommand(state, actorId, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.error.message}`);
  return result.state;
}

const offer = (gives: Partial<ResourceMap>, wants: Partial<ResourceMap>): GameCommand =>
  ({ type: 'offerTrade', offer: cards(gives), request: cards(wants) });
const refusal = (state: GameState, actorId: string, command: GameCommand) => {
  const result = applyCommand(state, actorId, command);
  return result.ok ? null : result.error.message;
};

describe('several open trades', () => {
  it('keeps offers separate and answers, confirms and cancels them by id', () => {
    let state = makeGame();
    give(state, 'p0', { wood: 1, sheep: 1 });
    give(state, 'p1', { ore: 1 });
    give(state, 'p2', { brick: 1 });
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p0', offer({ sheep: 1 }, { brick: 1 }));
    const [first, second] = state.trades.map(({ id }) => id) as [string, string];
    expect(first).not.toBe(second);
    state = run(state, 'p1', { type: 'respondTrade', offerId: first, accept: true });
    state = run(state, 'p2', { type: 'respondTrade', offerId: second, accept: true });
    expect(state.trades.map(({ responses }) => responses)).toEqual([{ p1: 'accepted' }, { p2: 'accepted' }]);
    // An acceptance counts only for the offer it answered.
    expect(refusal(state, 'p0', { type: 'confirmTrade', offerId: second, partnerId: 'p1' })).toMatch('not accepted');

    state = run(state, 'p0', { type: 'confirmTrade', offerId: second, partnerId: 'p2' });
    expect(state.trades.map(({ id }) => id)).toEqual([first]);
    expect(state.players[0]!.resources).toEqual(cards({ wood: 1, brick: 1 }));
    for (const stale of [
      { type: 'respondTrade', offerId: second, accept: true }, { type: 'cancelTrade', offerId: second },
      { type: 'confirmTrade', offerId: second, partnerId: 'p2' },
    ] as const) {
      expect(refusal(state, stale.type === 'respondTrade' ? 'p2' : 'p0', stale)).toMatch('no longer active');
    }
    expect(refusal(state, 'p1', { type: 'cancelTrade', offerId: first })).toMatch('Only the proposer');
    expect(run(state, 'p0', { type: 'cancelTrade', offerId: first }).trades).toEqual([]);
  });

  it('limits open offers per player and refuses an exact copy', () => {
    let state = makeGame();
    give(state, 'p0', { wood: 1 });
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    expect(refusal(state, 'p0', offer({ wood: 1 }, { ore: 1 }))).toMatch('already have this offer');
    state = run(state, 'p0', offer({ wood: 1 }, { brick: 1 }));
    state = run(state, 'p0', offer({ wood: 1 }, { sheep: 1 }));
    expect(state.trades).toHaveLength(MAX_OPEN_TRADES);
    expect(refusal(state, 'p0', offer({ wood: 1 }, { wheat: 1 }))).toMatch(`${MAX_OPEN_TRADES} open trade offers`);
    state = run(state, 'p0', { type: 'cancelTrade', offerId: state.trades[1]!.id });
    expect(run(state, 'p0', offer({ wood: 1 }, { wheat: 1 })).trades).toHaveLength(MAX_OPEN_TRADES);
  });

  it('counts the limit per player when several settlers offer to the active bot', () => {
    let state = makeGame({ maxOpenTrades: 1 });
    state.players[0]!.isBot = true;
    give(state, 'p1', { wood: 1 });
    give(state, 'p2', { wood: 1 });
    state = run(state, 'p1', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p2', offer({ wood: 1 }, { ore: 1 }));
    expect(state.trades.map(({ proposer }) => proposer)).toEqual(['p1', 'p2']);
    expect(refusal(state, 'p1', offer({ wood: 1 }, { sheep: 1 }))).toMatch('1 open');
  });

  it('keeps an offer the proposer can no longer pay, without telling anyone else', () => {
    let state = makeGame();
    give(state, 'p0', { wood: 1 });
    give(state, 'p1', { ore: 1, brick: 1 });
    give(state, 'p2', { brick: 1 });
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p0', offer({ wood: 1 }, { brick: 1 }));
    const [first, second] = state.trades.map(({ id }) => id) as [string, string];
    state = run(state, 'p1', { type: 'respondTrade', offerId: first, accept: true });
    const before = toView(state, 'p2');
    state = run(state, 'p0', { type: 'confirmTrade', offerId: first, partnerId: 'p1' });

    // The wood is gone, but the other settlers see and may do exactly what they could before.
    const after = toView(state, 'p2');
    expect(after.trades).toEqual(before.trades.slice(1));
    const accept = { type: 'respondTrade', offerId: second, accept: true } as const;
    expect(after.legal.commands).toContainEqual(accept);
    state = run(state, 'p2', accept);
    expect(getLegalCommands(state, 'p0').some(({ type }) => type === 'confirmTrade')).toBe(false);
    const hands = structuredClone(state.players);
    expect(refusal(state, 'p0', { type: 'confirmTrade', offerId: second, partnerId: 'p2' })).toMatch('no longer afford');
    expect(state.players).toEqual(hands);
  });

  it('asks a settler again once their hand changes, whether or not they could still pay', () => {
    for (const ore of [1, 3]) {
      let state = makeGame();
      give(state, 'p0', { wood: 1, sheep: 1 });
      give(state, 'p1', { ore });
      give(state, 'p2', { ore: 1 });
      state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
      state = run(state, 'p0', offer({ sheep: 1 }, { ore: 1 }));
      const [first, second] = state.trades.map(({ id }) => id) as [string, string];
      for (const offerId of [first, second]) state = run(state, 'p1', { type: 'respondTrade', offerId, accept: true });
      state = run(state, 'p2', { type: 'respondTrade', offerId: second, accept: true });
      state = run(state, 'p0', { type: 'confirmTrade', offerId: first, partnerId: 'p1' });
      expect(state.trades[0]!.responses).toEqual({ p2: 'accepted' });
    }
  });

  it.each(['endTurn', 'expiry', 'win', 'seven'] as const)('clears every offer on %s', (cause) => {
    let state = makeGame({ allowTradeBeforeRoll: true });
    give(state, 'p0', { wood: 1, ore: 3, wheat: 2 });
    if (cause === 'seven') {
      state.turn.hasRolled = false;
      state.phase = { kind: 'turn', ...state.turn };
    }
    state = run(state, 'p0', offer({ wood: 1 }, { sheep: 1 }));
    state = run(state, 'p0', offer({ wood: 1 }, { brick: 1 }));
    if (cause === 'endTurn') state = run(state, 'p0', { type: 'endTurn' });
    if (cause === 'expiry') {
      const move = expiredTurnMove(state)!;
      state = run(state, move.actorId, move.command);
    }
    if (cause === 'win') {
      state = structuredClone(state);
      const vertexId = Object.keys(state.board.vertices)[0]!;
      state.board.buildings[vertexId] = { playerId: 'p0', kind: 'settlement' };
      state.config.victoryPoints = 2;
      state = run(state, 'p0', { type: 'buildCity', vertexId });
      expect(state.phase.kind).toBe('gameOver');
    }
    if (cause === 'seven') {
      // Try seeds until the dice show a seven; other rolls must keep both offers.
      let seven: GameState | undefined;
      for (let value = 1; !seven && value < 200; value++) {
        const rolled = run({ ...state, rng: { value } }, 'p0', { type: 'rollDice' });
        if (rolled.lastDice![0] + rolled.lastDice![1] === 7) seven = rolled;
        else expect(rolled.trades).toHaveLength(2);
      }
      state = seven!;
    }
    expect(state.trades).toEqual([]);
  });

  it('holds offers through a knight but answers wait for the robber', () => {
    let state = makeGame();
    give(state, 'p0', { wood: 1 });
    give(state, 'p1', { ore: 1 });
    state.players[0]!.devCards = [{ id: 'k', type: 'knight', boughtOnTurn: 1 }];
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p0', { type: 'playKnight' });
    const respond = { type: 'respondTrade', offerId: state.trades[0]!.id, accept: true } as const;
    expect(refusal(state, 'p1', respond)).toMatch('during a turn');
    expect(getLegalCommands(state, 'p1')).toEqual([]);
    state = run(state, 'p0', getLegalCommands(state, 'p0')[0]!);
    expect(state.phase.kind).toBe('turn');
    expect(run(state, 'p1', respond).trades[0]!.responses.p1).toBe('accepted');
  });

  it('lets bots answer every offer once and never pay twice from one card', () => {
    let state = makeGame();
    for (const id of [1, 2, 3]) state.players[id]!.isBot = true;
    give(state, 'p0', { wood: 1, sheep: 1, brick: 1 });
    for (const id of ['p1', 'p2', 'p3']) give(state, id, { ore: 1, wheat: 1 });
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p0', offer({ sheep: 1 }, { ore: 1 }));
    state = run(state, 'p0', offer({ brick: 1 }, { ore: 1 }));
    let steps = 0;
    const settle = () => {
      for (let actor = nextBotActor(state); actor; actor = nextBotActor(state)) {
        const command = chooseBotCommand(state, actor);
        expect(command?.type).toBe('respondTrade');
        state = run(state, actor, command!);
        expect(++steps).toBeLessThan(30);
      }
    };
    settle();
    expect(steps).toBe(9);
    const supply = (resource: Resource) => state.bank[resource] + state.players.reduce((sum, p) => sum + p.resources[resource], 0);
    for (let confirm; (confirm = getLegalCommands(state, 'p0').find(({ type }) => type === 'confirmTrade'));) {
      state = run(state, 'p0', confirm);
      settle();
    }
    for (const resource of RESOURCES) expect(supply(resource)).toBe(19);
  });

  it('replays the same log to the same state, and keeps one offer at a time for older games', () => {
    const options = { gameId: 'replay', seed: 'replay-trades', players: ['a', 'b', 'c'].map((id) => ({ id, name: id, color: 'red' as const })) };
    const play = (config: Partial<GameConfig>) => {
      const initial = createReplayGame({ ...options, config });
      let state = initial;
      const log: CommandEnvelope[] = [];
      const send = (playerId: string, command: GameCommand) => {
        const result = applyCommand(state, playerId, command);
        if (result.ok) {
          log.push({ commandId: `${log.length}`, playerId, command });
          state = result.state;
        }
        return result;
      };
      while (state.phase.kind === 'setup') {
        const id = state.players[state.phase.seatIndex]!.id;
        send(id, chooseBotCommand(state, id)!);
      }
      while (!(state.phase.kind === 'turn' && state.turn.hasRolled)) {
        const id = state.phase.kind === 'discard' ? Object.keys(state.phase.pending)[0]! : state.turn.playerId;
        send(id, state.phase.kind === 'turn' ? { type: 'rollDice' } : chooseBotCommand(state, id)!);
      }
      const active = state.players.find(({ id }) => id === state.turn.playerId)!;
      const held = RESOURCES.find((resource) => active.resources[resource] > 0)!;
      const wanted = RESOURCES.filter((resource) => resource !== held);
      const results = wanted.slice(0, 2).map((resource) => send(active.id, offer({ [held]: 1 }, { [resource]: 1 })).ok);
      send(active.id, { type: 'endTurn' });
      const replayed = replayCommands(createReplayGame({ ...options, config }), log);
      expect(replayed.error).toBeNull();
      expect(stateHash(replayed.state)).toBe(stateHash(state));
      return results;
    };
    expect(play({ maxOpenTrades: MAX_OPEN_TRADES })).toEqual([true, true]);
    expect(play({})).toEqual([true, false]);
  });

  it('still shows the oldest offer to browser tabs that expect a single trade', () => {
    let state = makeGame();
    give(state, 'p0', { wood: 1 });
    expect(toView(state, 'p1')).toMatchObject({ trades: [], trade: null });
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    state = run(state, 'p0', offer({ wood: 1 }, { brick: 1 }));
    const view = toView(state, 'p1');
    expect(view.trades).toHaveLength(2);
    expect(view.trade).toEqual(view.trades[0]);
  });
});
