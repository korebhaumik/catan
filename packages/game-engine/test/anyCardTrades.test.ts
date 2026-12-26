import { describe, expect, it } from 'vitest';
import {
  applyCommand, chooseBotCommand, createGame, emptyResources, getLegalCommands, MAX_OPEN_TRADES, nextBotActor,
  RESOURCES, toView,
  type AnyCards, type GameCommand, type GameConfig, type GameState, type ResourceMap,
} from '../src';

const cards = (part: Partial<ResourceMap> = {}): ResourceMap => ({ ...emptyResources(), ...part });
const get = (count = 1): AnyCards => ({ side: 'request', count });
const give1 = (count = 1): AnyCards => ({ side: 'offer', count });

function makeGame(hands: Record<string, Partial<ResourceMap>>, config: Partial<GameConfig> = {}): GameState {
  const state = createGame({
    gameId: 'any-card', seed: 'any-card',
    config: { closeDeclinedTrades: true, maxOpenTrades: MAX_OPEN_TRADES, anyCardTrades: true, ...config },
    players: ['p0', 'p1', 'p2'].map((id) => ({ id, name: id.toUpperCase(), color: 'red' as const })),
  });
  state.turnNumber = 2;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  for (const player of state.players) {
    for (const resource of RESOURCES) {
      player.resources[resource] = hands[player.id]?.[resource] ?? 0;
      state.bank[resource] -= player.resources[resource];
    }
  }
  return state;
}

function run(state: GameState, actorId: string, command: GameCommand): GameState {
  const result = applyCommand(state, actorId, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.error.message}`);
  return result.state;
}
const refusal = (state: GameState, actorId: string, command: GameCommand) => {
  const result = applyCommand(state, actorId, command);
  return result.ok ? null : result.error.message;
};
const offer = (gives: Partial<ResourceMap>, wants: Partial<ResourceMap>, any?: AnyCards): GameCommand =>
  ({ type: 'offerTrade', offer: cards(gives), request: cards(wants), any });
const accept = (state: GameState, choice?: Partial<ResourceMap>, index = 0): GameCommand =>
  ({ type: 'respondTrade', offerId: state.trades[index]!.id, accept: true, ...(choice ? { choice: cards(choice) } : {}) });
const confirm = (state: GameState, partnerId: string, choice?: Partial<ResourceMap>): GameCommand =>
  ({ type: 'confirmTrade', offerId: state.trades[0]!.id, partnerId, ...(choice ? { choice: cards(choice) } : {}) });

describe('"any card" trades', () => {
  it('lets each settler name the card they would give and moves only the confirmed one', () => {
    let state = makeGame({ p0: { wood: 1 }, p1: { ore: 1, wheat: 1 }, p2: { brick: 1 } });
    state = run(state, 'p0', offer({ wood: 1 }, {}, get()));
    state = run(state, 'p1', accept(state, { ore: 1 }));
    state = run(state, 'p2', accept(state, { brick: 1 }));
    expect(getLegalCommands(state, 'p0').filter(({ type }) => type === 'confirmTrade')).toEqual([
      confirm(state, 'p1', { ore: 1 }), confirm(state, 'p2', { brick: 1 }),
    ]);
    const result = applyCommand(state, 'p0', confirm(state, 'p1', { ore: 1 }));
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.players.map(({ resources }) => resources)).toEqual([cards({ ore: 1 }), cards({ wood: 1, wheat: 1 }), cards({ brick: 1 })]);
    expect(result.events.at(-1)).toMatchObject({ type: 'tradeCompleted', data: { offer: cards({ wood: 1 }), request: cards({ ore: 1 }) } });
  });

  it('lets a settler name the card they want, and asks the proposer before giving it', () => {
    let state = makeGame({ p0: { wood: 1, sheep: 1 }, p1: { ore: 1 }, p2: { ore: 1 } });
    state = run(state, 'p0', offer({}, { ore: 1 }, give1()));
    // The proposer holds no brick. The settler is not told; only the proposer cannot confirm.
    state = run(state, 'p1', accept(state, { brick: 1 }));
    state = run(state, 'p2', accept(state, { sheep: 1 }));
    expect(getLegalCommands(state, 'p0').filter(({ type }) => type === 'confirmTrade')).toEqual([confirm(state, 'p2', { sheep: 1 })]);
    expect(refusal(state, 'p0', confirm(state, 'p1', { brick: 1 }))).toMatch('no longer afford');
    state = run(state, 'p0', confirm(state, 'p2', { sheep: 1 }));
    expect(state.players[0]!.resources).toEqual(cards({ wood: 1, ore: 1 }));
  });

  it('mixes named and open cards on one side', () => {
    let state = makeGame({ p0: { wood: 2 }, p1: { ore: 2, wheat: 1 } });
    state = run(state, 'p0', offer({ wood: 2 }, { ore: 1 }, get(2)));
    expect(refusal(state, 'p1', accept(state, { ore: 2 }))).toMatch('do not have');
    state = run(state, 'p1', accept(state, { ore: 1, wheat: 1 }));
    state = run(state, 'p0', confirm(state, 'p1', { ore: 1, wheat: 1 }));
    expect(state.players[0]!.resources).toEqual(cards({ ore: 2, wheat: 1 }));
    expect(state.players[1]!.resources).toEqual(cards({ wood: 2 }));
  });

  it('refuses answers that do not name exactly the open cards', () => {
    let state = makeGame({ p0: { wood: 2 }, p1: { ore: 2, wood: 1 } });
    state = run(state, 'p0', offer({ wood: 1 }, {}, get()));
    for (const choice of [undefined, {}, { ore: 2 }, { ore: 0.5, wheat: 0.5 }, { ore: 2, wheat: -1 }, { ore: NaN }]) {
      expect(refusal(state, 'p1', accept(state, choice))).not.toBeNull();
    }
    expect(refusal(state, 'p1', accept(state, { wood: 1 }))).toMatch('both offered and requested');
    expect(refusal(state, 'p1', accept(state, { wheat: 1 }))).toMatch('do not have');
    state = run(state, 'p0', offer({ wood: 1 }, { ore: 1 }));
    expect(refusal(state, 'p1', accept(state, { ore: 1 }, 1))).toMatch('already names its cards');
  });

  it('confirms the cards the proposer saw, not a later change', () => {
    let state = makeGame({ p0: { wood: 1 }, p1: { ore: 1, wheat: 1 } });
    state = run(state, 'p0', offer({ wood: 1 }, {}, get()));
    state = run(state, 'p1', accept(state, { ore: 1 }));
    const seen = confirm(state, 'p1', { ore: 1 });
    state = run(state, 'p1', accept(state, { wheat: 1 }));
    expect(refusal(state, 'p0', seen)).toMatch('have changed');
    expect(refusal(state, 'p0', confirm(state, 'p1'))).toMatch('have changed');
    state = run(state, 'p1', { type: 'respondTrade', offerId: state.trades[0]!.id, accept: false });
    expect(state.trades[0]!.choices).toEqual({});
    expect(refusal(state, 'p0', seen)).toMatch('not accepted');
  });

  it('validates the offer itself', () => {
    const state = makeGame({ p0: { wood: 1, sheep: 1 } });
    expect(refusal(state, 'p0', offer({}, {}, get()))).toMatch('at least one');
    expect(refusal(state, 'p0', offer({ wood: 1 }, {}, give1()))).toMatch('at least one');
    for (const count of [0, -1, 1.5, NaN]) expect(refusal(state, 'p0', offer({ wood: 1 }, {}, get(count)))).not.toBeNull();
    // Named and open cards must come out of the same hand.
    expect(refusal(state, 'p0', offer({ wood: 1 }, { ore: 1 }, give1(2)))).toMatch('do not have');
    expect(refusal(state, 'p0', offer({ wood: 1 }, { ore: 1 }, give1(1)))).toBeNull();
    const older = makeGame({ p0: { wood: 1 } });
    delete older.config.anyCardTrades;
    expect(refusal(older, 'p0', offer({ wood: 1 }, {}, get()))).toMatch('does not allow');
  });

  it('shows named cards only to the settler who named them and the proposer', () => {
    let state = makeGame({ p0: { wood: 1 }, p1: { ore: 1 }, p2: { brick: 1 } });
    state = run(state, 'p0', offer({ wood: 1 }, {}, get()));
    state = run(state, 'p1', accept(state, { ore: 1 }));
    state = run(state, 'p2', accept(state, { brick: 1 }));
    const choices = (viewer: string | null) => toView(state, viewer).trades[0]!.choices;
    expect(choices('p0')).toEqual({ p1: cards({ ore: 1 }), p2: cards({ brick: 1 }) });
    expect(choices('p1')).toEqual({ p1: cards({ ore: 1 }) });
    expect(choices('p2')).toEqual({ p2: cards({ brick: 1 }) });
    expect(choices(null)).toEqual({});
    for (const viewer of ['p1', 'p2', null]) {
      const accepted = toView(state, viewer).log.filter(({ type }) => type === 'tradeAccepted');
      for (const event of accepted) expect(event.data).toEqual({ tradeId: state.trades[0]!.id });
    }
    // Tabs that predate "?" would show such an offer without its open cards, so they skip it.
    expect(toView(state, 'p1').trade).toBeNull();
  });

  it('drops a named card together with its acceptance once the hand changes', () => {
    let state = makeGame({ p0: { wood: 1, sheep: 1 }, p1: { ore: 1, wheat: 1 } });
    state = run(state, 'p0', offer({ wood: 1 }, { wheat: 1 }));
    state = run(state, 'p0', offer({ sheep: 1 }, {}, get()));
    state = run(state, 'p1', accept(state));
    state = run(state, 'p1', accept(state, { ore: 1 }, 1));
    state = run(state, 'p0', confirm(state, 'p1'));
    expect(state.trades).toMatchObject([{ responses: {}, choices: {} }]);
  });

  it('lets bots name useful cards, never overpay, and always settle', () => {
    for (const any of [get(), get(2), give1(), give1(2)]) {
      let state = makeGame({
        p0: { wood: 2, sheep: 2, brick: 1 }, p1: { ore: 3, wheat: 2, wood: 1 }, p2: { sheep: 1 },
      });
      for (const id of [1, 2]) state.players[id]!.isBot = true;
      state = run(state, 'p0', any.side === 'request' ? offer({ wood: 1 }, {}, any) : offer({}, { ore: 1 }, any));
      let steps = 0;
      for (let actor = nextBotActor(state); actor; actor = nextBotActor(state)) {
        const command = chooseBotCommand(state, actor);
        expect(command?.type).toBe('respondTrade');
        // Two cards for one would be a gift.
        if (command?.type === 'respondTrade' && any.side === 'request' && any.count === 2) expect(command.accept).toBe(false);
        state = run(state, actor, command!);
        expect(++steps).toBeLessThanOrEqual(2);
      }
    }
  });

  it('makes a bot ask for the card its plan is missing', () => {
    let state = makeGame({ p0: { sheep: 1, wood: 1, wheat: 1 }, p1: { ore: 1, wheat: 1, brick: 2 } });
    state.players[1]!.isBot = true;
    state = run(state, 'p0', offer({}, { brick: 1 }, give1()));
    // With no board position to grow from, the bot is one wool short of a development card.
    expect(chooseBotCommand(state, 'p1')).toEqual(accept(state, { sheep: 1 }));
  });
});
