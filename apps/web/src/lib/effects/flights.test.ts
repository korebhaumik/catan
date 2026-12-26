import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, nextInt, toView, type GameCommand, type GameState, type PlayerId } from '@catan/game-engine';
import { DICE_SETTLE_MS, planFlights } from './flights';

const NONE = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };

function game(): GameState {
  const state = createGame({
    gameId: 'flights', seed: 'flights',
    players: [
      { id: 'me', name: 'Me', color: 'red' },
      { id: 'ada', name: 'Ada', color: 'teal' },
      { id: 'boris', name: 'Boris', color: 'purple' },
    ],
  });
  state.turnNumber = 2;
  state.turn = { playerId: 'me', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

function give(state: GameState, id: PlayerId, cards: Partial<typeof NONE>) {
  const player = state.players.find((item) => item.id === id)!;
  for (const [resource, count] of Object.entries(cards) as [keyof typeof NONE, number][]) {
    player.resources[resource] += count;
    state.bank[resource] -= count;
  }
}

function play(state: GameState, viewer: PlayerId | null, actor: PlayerId, command: GameCommand) {
  const result = applyCommand(state, actor, command);
  if (!result.ok) throw new Error(result.error.message);
  const before = toView(state, viewer), after = toView(result.state, viewer);
  return planFlights(after.log.filter(({ seq }) => seq > before.seq), before, after);
}

function forceDice(state: GameState, dice: [number, number]) {
  state.turn.hasRolled = false;
  state.phase = { kind: 'turn', ...state.turn };
  for (let value = 1; value < 100_000; value++) {
    const rng = { value };
    if (nextInt(rng, 6) + 1 === dice[0] && nextInt(rng, 6) + 1 === dice[1]) { state.rng.value = value; return; }
  }
  throw new Error('Cannot force dice');
}

describe('card flights', () => {
  it('sends produced cards from the rolled tile to each owner after the dice settle', () => {
    const state = game();
    const hex = Object.values(state.board.hexes).find(({ terrain }) => terrain === 'forest')!;
    for (const other of Object.values(state.board.hexes)) if (other.token === 2) other.token = 3;
    hex.token = 2;
    const [mine, theirs] = Object.values(state.board.vertices).filter(({ hexes }) => hexes.includes(hex.id));
    state.board.buildings[mine!.id] = { playerId: 'me', kind: 'city' };
    state.board.buildings[theirs!.id] = { playerId: 'ada', kind: 'settlement' };
    forceDice(state, [1, 1]);
    const flights = play(state, 'me', 'me', { type: 'rollDice' });
    expect(flights.map(({ face, from, to, amount }) => ({ face, from, to, amount }))).toEqual([
      { face: 'wood', from: `hex:${hex.id}`, to: 'hand:wood', amount: 1 },
      { face: 'wood', from: `hex:${hex.id}`, to: 'hand:wood', amount: 1 },
      { face: 'wood', from: `hex:${hex.id}`, to: 'player:ada', amount: 1 },
    ]);
    expect(flights.every(({ delay }) => delay > DICE_SETTLE_MS)).toBe(true);
  });

  it('shows a stolen card to the thief and victim, and face down to everyone else', () => {
    const state = game();
    give(state, 'ada', { ore: 1 });
    state.phase = { kind: 'steal', playerId: 'me', hexId: state.board.robberHex, candidates: ['ada'], reason: 'seven' };
    const steal: GameCommand = { type: 'steal', targetPlayerId: 'ada' };
    expect(play(state, 'me', 'me', steal)).toMatchObject([{ face: 'ore', from: 'player:ada', to: 'hand:ore' }]);
    expect(play(state, 'ada', 'me', steal)).toMatchObject([{ face: 'ore', from: 'hand:ore', to: 'player:me' }]);
    for (const bystander of ['boris', null]) {
      expect(play(state, bystander, 'me', steal)).toMatchObject([{ face: 'back', from: 'player:ada', to: 'player:me' }]);
    }
  });

  it('keeps rival discards and purchases face down', () => {
    const state = game();
    give(state, 'ada', { ore: 8 });
    state.phase = { kind: 'discard', pending: { ada: 4 } };
    const discarded = play(state, 'me', 'ada', { type: 'discard', resources: { ore: 4 } });
    expect(discarded).toHaveLength(4);
    expect(discarded.every(({ face, from, to }) => face === 'back' && from === 'player:ada' && to === 'bank')).toBe(true);
    expect(play(state, 'ada', 'ada', { type: 'discard', resources: { ore: 4 } })[0]).toMatchObject({ face: 'ore', from: 'hand:ore' });

    const buying = game();
    buying.turn.playerId = 'ada';
    buying.phase = { kind: 'turn', ...buying.turn };
    give(buying, 'ada', { sheep: 1, wheat: 1, ore: 1 });
    expect(play(buying, 'me', 'ada', { type: 'buyDevCard' })).toMatchObject([{ face: 'devBack', from: 'bank', to: 'player:ada' }]);
  });

  it('draws a large transfer as a few cards that still add up', () => {
    const state = game();
    give(state, 'ada', { wheat: 7 });
    state.players[0]!.devCards.push({ id: 'm', type: 'monopoly', boughtOnTurn: 0 });
    const flights = play(state, 'me', 'me', { type: 'playMonopoly', resource: 'wheat' });
    expect(flights).toHaveLength(4);
    expect(flights.reduce((sum, { amount }) => sum + amount, 0)).toBe(7);
  });

  it('crosses both sides of a bank trade', () => {
    const state = game();
    give(state, 'me', { brick: 4 });
    const flights = play(state, 'me', 'me', { type: 'maritimeTrade', give: 'brick', receive: 'ore' });
    expect(flights.slice(0, 4).every(({ face, to }) => face === 'brick' && to === 'bank')).toBe(true);
    expect(flights.at(-1)).toMatchObject({ face: 'ore', from: 'bank', to: 'hand:ore' });
  });

  it('moves a player trade only once the proposer picks a partner', () => {
    const state = game();
    give(state, 'me', { wood: 1 });
    give(state, 'ada', { ore: 1 });
    state.trades = [{ id: 't', proposer: 'me', offer: { ...NONE, wood: 1 }, request: { ...NONE, ore: 1 }, responses: {} }];
    expect(play(state, 'me', 'ada', { type: 'respondTrade', offerId: 't', accept: true })).toEqual([]);
    state.trades[0]!.responses.ada = 'accepted';
    expect(play(state, 'me', 'me', { type: 'confirmTrade', offerId: 't', partnerId: 'ada' })).toMatchObject([
      { face: 'wood', from: 'hand:wood', to: 'player:ada' },
      { face: 'ore', from: 'player:ada', to: 'hand:ore' },
    ]);
  });
});
