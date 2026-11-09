import type { GameCommand, GameState, PlayerId, Resource, ResourceMap } from '../model/types';
import { RESOURCES } from '../model/types';
import { addResources, canAfford, emptyResources, resourceTotal, subtractResources } from '../model/resources';
import { bestBankRatio, canPayFor } from './placement';
import { RuleError } from '../model/errors';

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
  state: Pick<GameState, 'trade' | 'turn'>,
  playerId: PlayerId,
): boolean {
  const trade = state.trade;
  return !!trade && trade.proposer !== playerId &&
    (trade.proposer === state.turn.playerId || playerId === state.turn.playerId);
}

export function validateTradeMaps(offer: ResourceMap, request: ResourceMap): void {
  if (resourceTotal(offer) === 0 || resourceTotal(request) === 0) {
    throw new RuleError('TRADE_INVALID', 'A trade must give and receive at least one resource');
  }
  for (const resource of RESOURCES) {
    if (offer[resource] < 0 || request[resource] < 0) {
      throw new RuleError('TRADE_INVALID', 'Trade amounts cannot be negative');
    }
    if (offer[resource] > 0 && request[resource] > 0) {
      throw new RuleError('TRADE_INVALID', 'The same resource cannot be both offered and requested');
    }
  }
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

export function tradeCommandValue(offer: ResourceMap, request: ResourceMap): number {
  return resourceTotal(offer) - resourceTotal(request);
}

export function emptyTradeMaps(): { offer: ResourceMap; request: ResourceMap } {
  return { offer: emptyResources(), request: emptyResources() };
}

export function canRespondWithTrade(
  state: GameState,
  playerId: PlayerId,
  command: Extract<GameCommand, { type: 'respondTrade' }>,
): boolean {
  const trade = state.trade;
  if (!trade || trade.id !== command.offerId || !isTradeResponder(state, playerId)) return false;
  if (!command.accept) return true;
  return canExecuteDomesticTrade(state, trade.offer, trade.request, trade.proposer, playerId);
}
