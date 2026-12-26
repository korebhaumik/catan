import type { AnyCards, GameState, PlayerId, Resource, ResourceMap, TradeOffer } from '../model/types';
import { RESOURCES } from '../model/types';
import { addResources, canAfford, hasResources, resourceTotal, subtractResources } from '../model/resources';
import { bestBankRatio } from './placement';
import { RuleError } from '../model/errors';

/** Open offers each player may have in games played now. */
export const MAX_OPEN_TRADES = 3;

/** Whether this player has room for another open offer. */
export function canOpenTrade(state: Pick<GameState, 'trades' | 'config'>, playerId: PlayerId): boolean {
  const limit = state.config.maxOpenTrades;
  if (limit === undefined) return state.trades.length === 0;
  return state.trades.filter((trade) => trade.proposer === playerId).length < limit;
}

export function canOfferToActiveBot(
  state: Pick<GameState, 'phase' | 'config'> & { players: readonly { id: PlayerId; isBot: boolean }[] },
  playerId: PlayerId | null,
): boolean {
  const phase = state.phase;
  return Boolean(state.config.allowOffersToActiveBot && state.config.allowDomesticTrade &&
    playerId && phase.kind === 'turn' && phase.hasRolled && phase.playerId !== playerId &&
    state.players.some((player) => player.id === phase.playerId && player.isBot));
}

export function isTradeResponder(
  state: Pick<GameState, 'turn'>,
  trade: Pick<TradeOffer, 'proposer'>,
  playerId: PlayerId,
): boolean {
  return trade.proposer !== playerId &&
    (trade.proposer === state.turn.playerId || playerId === state.turn.playerId);
}

export function validateTradeMaps(offer: ResourceMap, request: ResourceMap, any?: AnyCards): void {
  if (any && (!Number.isInteger(any.count) || any.count < 1)) {
    throw new RuleError('TRADE_INVALID', 'Trade amounts must be non-negative integers');
  }
  const anyOn = (side: AnyCards['side']) => any?.side === side ? any.count : 0;
  if (resourceTotal(offer) + anyOn('offer') === 0 || resourceTotal(request) + anyOn('request') === 0) {
    throw new RuleError('TRADE_INVALID', 'A trade must give and receive at least one resource');
  }
  for (const resource of RESOURCES) {
    if (!Number.isInteger(offer[resource]) || !Number.isInteger(request[resource]) ||
      offer[resource] < 0 || request[resource] < 0) {
      throw new RuleError('TRADE_INVALID', 'Trade amounts must be non-negative integers');
    }
    if (offer[resource] > 0 && request[resource] > 0) {
      throw new RuleError('TRADE_INVALID', 'The same resource cannot be both offered and requested');
    }
  }
}

/** The concrete cards of a deal once `choice` stands in for its "any" cards. */
export function tradeTerms(
  trade: Pick<TradeOffer, 'offer' | 'request' | 'any'>,
  choice?: ResourceMap,
): { offer: ResourceMap; request: ResourceMap } {
  const terms = { offer: { ...trade.offer }, request: { ...trade.request } };
  if (trade.any && choice) addResources(terms[trade.any.side], choice);
  return terms;
}

/** Whether a hand could back an offer, counting "any" cards against what is left of it. */
export function canBackOffer(hand: ResourceMap, offer: ResourceMap, any?: AnyCards): boolean {
  return hasResources(hand, offer) &&
    resourceTotal(hand) >= resourceTotal(offer) + (any?.side === 'offer' ? any.count : 0);
}

/** Check the cards an answer names and return the deal it would make. */
export function chosenTerms(trade: TradeOffer, choice?: ResourceMap): { offer: ResourceMap; request: ResourceMap } {
  if (!trade.any) {
    if (choice) throw new RuleError('TRADE_INVALID', 'This offer already names its cards');
    return tradeTerms(trade);
  }
  if (!choice || resourceTotal(choice) !== trade.any.count) {
    throw new RuleError('TRADE_INVALID', `Name ${trade.any.count} ${trade.any.count === 1 ? 'card' : 'cards'} for this offer`);
  }
  if (RESOURCES.some((resource) => !Number.isInteger(choice[resource]) || choice[resource] < 0)) {
    throw new RuleError('TRADE_INVALID', 'Trade amounts must be non-negative integers');
  }
  const terms = tradeTerms(trade, choice);
  validateTradeMaps(terms.offer, terms.request);
  return terms;
}

export function executeBankTrade(
  state: GameState,
  playerId: PlayerId,
  give: Resource,
  receive: Resource,
): void {
  if (give === receive) throw new RuleError('TRADE_INVALID', 'Choose two different resources');
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new RuleError('INVALID_COMMAND', 'Unknown player');
  const ratio = bestBankRatio(state, playerId, give);
  if (player.resources[give] < ratio) {
    throw new RuleError('INSUFFICIENT_RESOURCES', `You need ${ratio} ${give} for this trade`);
  }
  if (state.bank[receive] < 1) throw new RuleError('BANK_EMPTY', `The bank has no ${receive}`);
  player.resources[give] -= ratio;
  state.bank[give] += ratio;
  state.bank[receive] -= 1;
  player.resources[receive] += 1;
}

export function canExecuteDomesticTrade(
  state: GameState,
  offer: ResourceMap,
  request: ResourceMap,
  proposerId: PlayerId,
  responderId: PlayerId,
): boolean {
  const proposer = state.players.find((candidate) => candidate.id === proposerId);
  const responder = state.players.find((candidate) => candidate.id === responderId);
  if (!proposer || !responder) return false;
  return canAfford(proposer.resources, offer) && canAfford(responder.resources, request);
}

export function executeDomesticTrade(
  state: GameState,
  offer: ResourceMap,
  request: ResourceMap,
  proposerId: PlayerId,
  responderId: PlayerId,
): void {
  if (!canExecuteDomesticTrade(state, offer, request, proposerId, responderId)) {
    throw new RuleError('TRADE_INVALID', 'One side can no longer afford the trade');
  }
  const proposer = state.players.find((candidate) => candidate.id === proposerId);
  const responder = state.players.find((candidate) => candidate.id === responderId);
  if (!proposer || !responder) throw new RuleError('TRADE_INVALID', 'Unknown player');
  subtractResources(proposer.resources, offer);
  addResources(proposer.resources, request);
  subtractResources(responder.resources, request);
  addResources(responder.resources, offer);
}
