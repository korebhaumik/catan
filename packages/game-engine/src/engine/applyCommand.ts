import { produce } from 'immer';
import { assertInvariants } from './invariants';
import type {
  AnyCards,
  GameCommand,
  GameEvent,
  GameEventType,
  GameState,
  PlayerId,
  PlayerState,
  Resource,
  ResourceMap,
  TradeOffer,
} from '../model/types';
import { RESOURCES } from '../model/types';
import { RuleError, ruleError } from '../model/errors';
import {
  addResources,
  canAfford,
  emptyResources,
  hasResources,
  resourceTotal,
  subtractResources,
} from '../model/resources';
import {
  bestBankRatio,
  canPlaceRoad,
  canPlaceSettlement,
  canUpgradeToCity,
  COSTS,
} from '../rules/placement';
import {
  calculateVictoryPoints,
  updateLargestArmy,
  updateLongestRoad,
} from '../rules/scoring';
import {
  discardAmountForHand,
  grantStartingResources,
  produceResources,
  robberCandidates,
  rollDice,
  stealRandomResource,
} from '../rules/production';
import {
  canBackOffer,
  canExecuteDomesticTrade,
  canOfferToActiveBot,
  canOpenTrade,
  chosenTerms,
  executeBankTrade,
  executeDomesticTrade,
  isTradeResponder,
  validateTradeMaps,
} from '../rules/trade';
import { findPlayableCard } from '../rules/development';

function getPlayer(state: GameState, playerId: PlayerId): PlayerState {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) ruleError('INVALID_COMMAND', 'Unknown player');
  return player;
}

function emit(
  state: GameState,
  type: GameEventType,
  message: string,
  playerId?: PlayerId,
  data?: Record<string, unknown>,
  privateTo?: PlayerId[],
  resultsOnly?: GameEvent['resultsOnly'],
): void {
  const event: GameEvent = { seq: state.seq + 1, type, message };
  if (playerId) event.playerId = playerId;
  if (data) event.data = data;
  if (privateTo) event.privateTo = privateTo;
  if (resultsOnly) event.resultsOnly = resultsOnly;
  state.seq += 1;
  state.log.push(event);
}

function pay(state: GameState, player: PlayerState, cost: ResourceMap): void {
  if (!canAfford(player.resources, cost)) {
    ruleError('INSUFFICIENT_RESOURCES', 'You do not have the required resources');
  }
  for (const resource of RESOURCES) {
    player.resources[resource] -= cost[resource];
    state.bank[resource] += cost[resource];
  }
}

function requireTurn(state: GameState, actorId: PlayerId): PlayerState {
  if (state.phase.kind === 'gameOver') ruleError('GAME_OVER', 'The game is over');
  if (state.phase.kind !== 'turn' || state.turn.playerId !== actorId) {
    ruleError('NOT_YOUR_TURN', 'It is not your turn');
  }
  return getPlayer(state, actorId);
}

function requireSetupActor(state: GameState, actorId: PlayerId): PlayerState {
  if (state.phase.kind !== 'setup') ruleError('WRONG_PHASE', 'The game is not in setup');
  const player = state.players[state.phase.seatIndex];
  if (!player || player.id !== actorId) ruleError('NOT_YOUR_TURN', 'It is not your setup turn');
  return player;
}

function setTurnFlags(
  state: GameState,
  flags: Partial<Pick<GameState['turn'], 'hasRolled' | 'devCardPlayed' | 'freeRoads'>>,
): void {
  Object.assign(state.turn, flags);
  if (state.phase.kind === 'turn') Object.assign(state.phase, flags);
}

function finishGame(state: GameState, winnerId: PlayerId): void {
  if (state.phase.kind === 'gameOver') return;
  state.winnerId = winnerId;
  state.phase = { kind: 'gameOver', winnerId };
  state.trades = [];
  const winner = state.players.find((player) => player.id === winnerId);
  emit(state, 'gameWon', `${winner?.name ?? 'A player'} wins the game!`, winnerId, {
    winnerId,
  });
}

function maybeWin(state: GameState, playerId: PlayerId): boolean {
  if (state.phase.kind === 'gameOver') return true;
  if (calculateVictoryPoints(state, playerId) >= state.config.victoryPoints) {
    finishGame(state, playerId);
    return true;
  }
  return false;
}

function afterRoadOrBuildingChange(state: GameState, actorId: PlayerId): boolean {
  if (updateLongestRoad(state)) {
    const holder = state.awards.longestRoad;
    emit(
      state,
      'longestRoadChanged',
      holder
        ? `${getPlayer(state, holder).name} has the Longest Road`
        : 'The Longest Road award is unclaimed',
      holder ?? actorId,
      { holder },
    );
  }
  return maybeWin(state, actorId);
}

function afterKnight(state: GameState, actorId: PlayerId): boolean {
  if (updateLargestArmy(state)) {
    const holder = state.awards.largestArmy;
    emit(
      state,
      'largestArmyChanged',
      holder
        ? `${getPlayer(state, holder).name} has the Largest Army`
        : 'The Largest Army award is unclaimed',
      holder ?? actorId,
      { holder },
    );
  }
  return maybeWin(state, actorId);
}

function takePlayableCard(
  state: GameState,
  player: PlayerState,
  type: 'knight' | 'roadBuilding' | 'yearOfPlenty' | 'monopoly',
): void {
  if (state.turn.devCardPlayed) {
    ruleError('CARD_NOT_PLAYABLE', 'You have already played a development card this turn');
  }
  const cardId = findPlayableCard(state, player.id, type);
  if (!cardId) ruleError('CARD_NOT_PLAYABLE', 'That development card is not playable');
  player.devCards = player.devCards.filter((card) => card.id !== cardId);
}

function validateResourceMap(map: Partial<ResourceMap>, label: string): ResourceMap {
  const normalized = emptyResources();
  for (const resource of RESOURCES) {
    const amount = map[resource] ?? 0;
    if (!Number.isInteger(amount) || amount < 0) {
      ruleError('INVALID_COMMAND', `${label} contains an invalid amount of ${resource}`);
    }
    normalized[resource] = amount;
  }
  return normalized;
}

function takeFromBank(state: GameState, player: PlayerState, resources: ResourceMap): void {
  for (const resource of RESOURCES) {
    if (resources[resource] > state.bank[resource]) {
      ruleError('BANK_EMPTY', `The bank does not have enough ${resource}`);
    }
  }
  for (const resource of RESOURCES) {
    state.bank[resource] -= resources[resource];
    player.resources[resource] += resources[resource];
  }
}

function applySetupSettlement(state: GameState, actorId: PlayerId, vertexId: string): void {
  if (state.phase.kind !== 'setup' || state.phase.step !== 'settlement') {
    ruleError('WRONG_PHASE', 'A settlement cannot be placed now');
  }
  const player = requireSetupActor(state, actorId);
  if (!canPlaceSettlement(state, actorId, vertexId, { setup: true })) {
    ruleError('INVALID_PLACEMENT', 'That intersection is not a legal settlement placement');
  }
  state.board.buildings[vertexId] = { playerId: actorId, kind: 'settlement' };
  const granted = state.phase.round === 2 ? grantStartingResources(state, actorId, vertexId) : null;
  emit(
    state,
    'setupSettlementPlaced',
    `${player.name} placed a settlement`,
    actorId,
    granted ? { vertexId, granted } : { vertexId },
  );
  state.phase.step = 'road';
  state.phase.lastSettlement = vertexId;
}

function advanceSetup(state: GameState): void {
  if (state.phase.kind !== 'setup') return;
  const lastSeat = state.players.length - 1;
  if (state.phase.round === 1) {
    if (state.phase.seatIndex === lastSeat) {
      state.phase.round = 2;
      state.phase.seatIndex = lastSeat;
    } else {
      state.phase.seatIndex += 1;
    }
    state.phase.step = 'settlement';
    state.phase.lastSettlement = null;
    return;
  }

  if (state.phase.seatIndex > 0) {
    state.phase.seatIndex -= 1;
    state.phase.step = 'settlement';
    state.phase.lastSettlement = null;
    return;
  }

  const firstPlayer = state.players[0];
  if (!firstPlayer) return;
  state.turnNumber = 1;
  state.turn = {
    playerId: firstPlayer.id,
    hasRolled: false,
    devCardPlayed: false,
    freeRoads: 0,
  };
  state.phase = {
    kind: 'turn',
    playerId: firstPlayer.id,
    hasRolled: false,
    devCardPlayed: false,
    freeRoads: 0,
  };
  emit(state, 'turnStarted', `${firstPlayer.name}'s turn`, firstPlayer.id);
}

function applySetupRoad(state: GameState, actorId: PlayerId, edgeId: string): void {
  if (state.phase.kind !== 'setup' || state.phase.step !== 'road') {
    ruleError('WRONG_PHASE', 'A road cannot be placed now');
  }
  const player = requireSetupActor(state, actorId);
  const setupVertex = state.phase.lastSettlement;
  if (!canPlaceRoad(state, actorId, edgeId, { setup: true, setupVertex })) {
    ruleError('INVALID_PLACEMENT', 'That edge is not a legal setup road');
  }
  state.board.roads[edgeId] = actorId;
  emit(state, 'setupRoadPlaced', `${player.name} placed a road`, actorId, { edgeId });
  advanceSetup(state);
}

function applyRollDice(state: GameState, actorId: PlayerId): void {
  const player = requireTurn(state, actorId);
  if (state.turn.hasRolled) ruleError('WRONG_PHASE', 'You have already rolled this turn');
  const dice = rollDice(state);
  state.lastDice = dice;
  setTurnFlags(state, { hasRolled: true });
  const total = dice[0] + dice[1];
  emit(state, 'diceRolled', `${player.name} rolled ${dice[0]} + ${dice[1]} = ${total}`, actorId, {
    dice,
    total,
  });

  if (total === 7) {
    state.trades = [];
    const pending: Record<PlayerId, number> = {};
    for (const candidate of state.players) {
      const amount = discardAmountForHand(state, candidate.id);
      if (amount > 0) pending[candidate.id] = amount;
    }
    if (Object.keys(pending).length > 0) {
      state.phase = { kind: 'discard', pending };
      emit(state, 'discardRequired', 'Players must discard half of their resource cards', actorId, {
        pending,
      });
    } else {
      state.phase = { kind: 'robber', playerId: actorId, reason: 'seven' };
    }
    return;
  }

  const result = produceResources(state, total);
  emit(state, 'resourcesProduced', `Resources produced for ${total}`, actorId, {
    dice,
    production: result.production,
    blockedResources: result.blockedResources,
  });
}

function applyBuildRoad(state: GameState, actorId: PlayerId, edgeId: string): void {
  const player = requireTurn(state, actorId);
  const free = state.turn.freeRoads > 0;
  if (!state.turn.hasRolled && !free) {
    ruleError('WRONG_PHASE', 'You must roll before building');
  }
  if (!canPlaceRoad(state, actorId, edgeId, { setup: false })) {
    ruleError('INVALID_PLACEMENT', 'That edge is not a legal road placement');
  }
  if (free) {
    setTurnFlags(state, { freeRoads: state.turn.freeRoads - 1 });
  } else {
    pay(state, player, { ...COSTS.road });
  }
  state.board.roads[edgeId] = actorId;
  emit(state, 'roadBuilt', `${player.name} built a road`, actorId, { edgeId, free });
  afterRoadOrBuildingChange(state, actorId);
}

function applyBuildSettlement(state: GameState, actorId: PlayerId, vertexId: string): void {
  const player = requireTurn(state, actorId);
  if (!state.turn.hasRolled) ruleError('WRONG_PHASE', 'You must roll before building');
  if (!canPlaceSettlement(state, actorId, vertexId, { setup: false })) {
    ruleError('INVALID_PLACEMENT', 'That intersection is not a legal settlement placement');
  }
  pay(state, player, { ...COSTS.settlement });
  state.board.buildings[vertexId] = { playerId: actorId, kind: 'settlement' };
  emit(state, 'settlementBuilt', `${player.name} built a settlement`, actorId, { vertexId });
  afterRoadOrBuildingChange(state, actorId);
}

function applyBuildCity(state: GameState, actorId: PlayerId, vertexId: string): void {
  const player = requireTurn(state, actorId);
  if (!state.turn.hasRolled) ruleError('WRONG_PHASE', 'You must roll before building');
  if (!canUpgradeToCity(state, actorId, vertexId)) {
    ruleError('INVALID_PLACEMENT', 'That settlement cannot be upgraded to a city');
  }
  pay(state, player, { ...COSTS.city });
  state.board.buildings[vertexId] = { playerId: actorId, kind: 'city' };
  emit(state, 'cityBuilt', `${player.name} upgraded a settlement to a city`, actorId, { vertexId });
  afterRoadOrBuildingChange(state, actorId);
}

function applyBuyDevCard(state: GameState, actorId: PlayerId): void {
  const player = requireTurn(state, actorId);
  if (!state.turn.hasRolled) ruleError('WRONG_PHASE', 'You must roll before buying a development card');
  if (state.devDeck.length === 0) ruleError('BANK_EMPTY', 'The development card deck is empty');
  pay(state, player, { ...COSTS.devCard });
  const type = state.devDeck.shift();
  if (!type) ruleError('BANK_EMPTY', 'The development card deck is empty');
  state.devCardCounter += 1;
  const card = {
    id: `dev-${state.devCardCounter}`,
    type,
    boughtOnTurn: state.turnNumber,
  };
  player.devCards.push(card);
  emit(state, 'devCardBought', `${player.name} bought a development card`, actorId, { type }, [
    actorId,
  ]);
  maybeWin(state, actorId);
}

function applyPlayKnight(state: GameState, actorId: PlayerId): void {
  const player = requireTurn(state, actorId);
  takePlayableCard(state, player, 'knight');
  setTurnFlags(state, { devCardPlayed: true });
  player.knightsPlayed += 1;
  emit(state, 'knightPlayed', `${player.name} played a knight`, actorId, {
    knightsPlayed: player.knightsPlayed,
  });
  if (afterKnight(state, actorId)) return;
  state.phase = { kind: 'robber', playerId: actorId, reason: 'knight' };
}

function applyPlayRoadBuilding(state: GameState, actorId: PlayerId): void {
  const player = requireTurn(state, actorId);
  takePlayableCard(state, player, 'roadBuilding');
  setTurnFlags(state, { devCardPlayed: true, freeRoads: 2 });
  emit(state, 'roadBuildingStarted', `${player.name} played Road Building`, actorId);
}

function applyPlayYearOfPlenty(
  state: GameState,
  actorId: PlayerId,
  resources: [Resource, Resource],
): void {
  const player = requireTurn(state, actorId);
  takePlayableCard(state, player, 'yearOfPlenty');
  const requested = emptyResources();
  for (const resource of resources) requested[resource] += 1;
  takeFromBank(state, player, requested);
  setTurnFlags(state, { devCardPlayed: true });
  emit(state, 'yearOfPlentyUsed', `${player.name} played Year of Plenty`, actorId, { resources });
}

function applyPlayMonopoly(state: GameState, actorId: PlayerId, resource: Resource): void {
  const player = requireTurn(state, actorId);
  takePlayableCard(state, player, 'monopoly');
  let total = 0;
  const monopolyLosses: Record<PlayerId, number> = {};
  for (const other of state.players) {
    if (other.id === actorId) continue;
    const amount = other.resources[resource];
    if (amount <= 0) continue;
    other.resources[resource] = 0;
    player.resources[resource] += amount;
    monopolyLosses[other.id] = amount;
    total += amount;
  }
  setTurnFlags(state, { devCardPlayed: true });
  emit(state, 'monopolyUsed', `${player.name} monopolized ${resource}`, actorId, {
    resource,
    total,
  }, undefined, { monopolyLosses });
}

function applyMaritimeTrade(
  state: GameState,
  actorId: PlayerId,
  give: Resource,
  receive: Resource,
): void {
  const player = requireTurn(state, actorId);
  if (!state.turn.hasRolled && !state.config.allowTradeBeforeRoll) {
    ruleError('WRONG_PHASE', 'You must roll before trading');
  }
  const ratio = bestBankRatio(state, actorId, give);
  executeBankTrade(state, actorId, give, receive);
  emit(
    state,
    'maritimeTrade',
    `${player.name} traded ${ratio} ${give} for 1 ${receive}`,
    actorId,
    { give, receive, ratio },
  );
}

function applyOfferTrade(
  state: GameState,
  actorId: PlayerId,
  offer: ResourceMap,
  request: ResourceMap,
  any?: AnyCards,
): void {
  const player = canOfferToActiveBot(state, actorId) ? getPlayer(state, actorId) : requireTurn(state, actorId);
  if (!state.turn.hasRolled && !state.config.allowTradeBeforeRoll) {
    ruleError('WRONG_PHASE', 'You must roll before trading');
  }
  if (!state.config.allowDomesticTrade) ruleError('INVALID_COMMAND', 'Domestic trading is disabled');
  if (!canOpenTrade(state, actorId)) {
    ruleError('TRADE_INVALID', state.config.maxOpenTrades === undefined
      ? 'There is already an active trade offer'
      : `You can have ${state.config.maxOpenTrades} open trade offers at a time`);
  }
  if (any && !state.config.anyCardTrades) ruleError('TRADE_INVALID', 'This game does not allow "any card" offers');
  validateTradeMaps(offer, request, any);
  if (state.trades.some((open) => open.proposer === actorId &&
    open.any?.side === any?.side && open.any?.count === any?.count &&
    RESOURCES.every((resource) => open.offer[resource] === offer[resource] && open.request[resource] === request[resource]))) {
    ruleError('TRADE_INVALID', 'You already have this offer open');
  }
  if (!canBackOffer(player.resources, offer, any)) {
    ruleError('INSUFFICIENT_RESOURCES', 'You do not have the resources you offered');
  }
  const trade: TradeOffer = {
    id: `trade-${state.seq + 1}`,
    proposer: actorId,
    offer: { ...offer },
    request: { ...request },
    responses: {},
    ...(any ? { any: { ...any }, choices: {} } : {}),
  };
  state.trades.push(trade);
  emit(state, 'tradeOffered', `${player.name} offered a trade`, actorId, {
    tradeId: trade.id,
    offer,
    request,
    ...(any ? { any } : {}),
  });
}

function findTrade(state: GameState, offerId: string): TradeOffer {
  const trade = state.trades.find((candidate) => candidate.id === offerId);
  if (!trade) ruleError('TRADE_INVALID', 'That trade offer is no longer active');
  return trade;
}

function removeTrade(state: GameState, offerId: string): void {
  state.trades = state.trades.filter((trade) => trade.id !== offerId);
}

/**
 * Accepting is a promise made from the hand a player held at that moment. Once the hand changes, ask
 * again. The rule never looks at what they can still pay, so it says nothing about hidden cards.
 */
function reopenAcceptances(before: GameState, state: GameState): void {
  if (state.config.maxOpenTrades === undefined) return;
  for (const player of state.players) {
    const held = before.players.find((candidate) => candidate.id === player.id)?.resources;
    if (held && RESOURCES.every((resource) => held[resource] === player.resources[resource])) continue;
    for (const trade of state.trades) {
      if (trade.responses[player.id] !== 'accepted') continue;
      delete trade.responses[player.id];
      delete trade.choices?.[player.id];
    }
  }
}

function applyRespondTrade(
  state: GameState,
  actorId: PlayerId,
  offerId: string,
  accept: boolean,
  choice?: ResourceMap,
): void {
  if (state.phase.kind !== 'turn') ruleError('WRONG_PHASE', 'Trades can only be answered during a turn');
  const trade = findTrade(state, offerId);
  if (trade.proposer === actorId) ruleError('TRADE_INVALID', 'You cannot respond to your own trade');
  if (!isTradeResponder(state, trade, actorId)) {
    ruleError('TRADE_INVALID', 'Only the active player can respond to this offer');
  }
  const responder = getPlayer(state, actorId);
  if (accept) {
    // Accepting only marks the responder as willing; the proposer chooses a partner with confirmTrade.
    // Never report whether the proposer can still pay: that would reveal their hand.
    if (!canAfford(responder.resources, chosenTerms(trade, choice).request)) {
      ruleError('INSUFFICIENT_RESOURCES', 'You do not have the requested resources');
    }
    if (choice && trade.choices) trade.choices[actorId] = { ...choice };
    trade.responses[actorId] = 'accepted';
    emit(state, 'tradeAccepted', `${responder.name} accepted the trade`, actorId, {
      tradeId: trade.id,
    });
  } else {
    trade.responses[actorId] = 'declined';
    delete trade.choices?.[actorId];
    emit(state, 'tradeDeclined', `${responder.name} declined the trade`, actorId, {
      tradeId: trade.id,
    });
    if (state.config.closeDeclinedTrades && state.players.every((player) =>
      !isTradeResponder(state, trade, player.id) || trade.responses[player.id] === 'declined',
    )) {
      removeTrade(state, trade.id);
    }
  }
}

function applyConfirmTrade(
  state: GameState,
  actorId: PlayerId,
  offerId: string,
  partnerId: PlayerId,
  choice?: ResourceMap,
): void {
  if (state.phase.kind !== 'turn') ruleError('WRONG_PHASE', 'Trades can only be completed during a turn');
  const trade = findTrade(state, offerId);
  if (trade.proposer !== actorId) ruleError('TRADE_INVALID', 'Only the proposer can choose a trade partner');
  if (!isTradeResponder(state, trade, partnerId) || trade.responses[partnerId] !== 'accepted') {
    ruleError('TRADE_INVALID', 'That player has not accepted this trade');
  }
  // The proposer confirms the cards they were shown, not whatever the partner named since.
  const named = trade.choices?.[partnerId];
  if (named && !(choice && RESOURCES.every((resource) => choice[resource] === named[resource]))) {
    ruleError('TRADE_INVALID', 'The cards in this trade have changed');
  }
  const terms = chosenTerms(trade, choice);
  if (!canExecuteDomesticTrade(state, terms.offer, terms.request, trade.proposer, partnerId)) {
    ruleError('TRADE_INVALID', 'One side can no longer afford the trade');
  }
  executeDomesticTrade(state, terms.offer, terms.request, trade.proposer, partnerId);
  removeTrade(state, trade.id);
  const proposer = getPlayer(state, actorId);
  const partner = getPlayer(state, partnerId);
  // The event belongs to the partner so match statistics credit both sides as before.
  emit(state, 'tradeCompleted', `${proposer.name} traded with ${partner.name}`, partnerId, {
    tradeId: trade.id,
    proposerId: actorId,
    ...terms,
  });
}

function applyCancelTrade(state: GameState, actorId: PlayerId, offerId: string): void {
  const trade = findTrade(state, offerId);
  if (trade.proposer !== actorId) ruleError('TRADE_INVALID', 'Only the proposer can cancel this trade');
  removeTrade(state, trade.id);
  emit(state, 'tradeCancelled', 'The trade offer was cancelled', actorId, { tradeId: offerId });
}

function applyDiscard(state: GameState, actorId: PlayerId, resources: Partial<ResourceMap>): void {
  if (state.phase.kind !== 'discard') ruleError('WRONG_PHASE', 'No discard is pending');
  const required = state.phase.pending[actorId];
  if (required === undefined) ruleError('INVALID_COMMAND', 'You do not need to discard');
  const player = getPlayer(state, actorId);
  const normalized = validateResourceMap(resources, 'Discard');
  if (resourceTotal(normalized) !== required) {
    ruleError('INVALID_COMMAND', `You must discard exactly ${required} cards`);
  }
  if (!hasResources(player.resources, normalized)) {
    ruleError('INSUFFICIENT_RESOURCES', 'You cannot discard cards you do not have');
  }
  subtractResources(player.resources, normalized);
  addResources(state.bank, normalized);
  delete state.phase.pending[actorId];
  emit(state, 'resourcesDiscarded', `${player.name} discarded ${required} cards`, actorId, {
    count: required,
  });
  if (Object.keys(state.phase.pending).length === 0) {
    state.phase = { kind: 'robber', playerId: state.turn.playerId, reason: 'seven' };
  }
}

function applyMoveRobber(state: GameState, actorId: PlayerId, hexId: string): void {
  if (state.phase.kind !== 'robber') ruleError('WRONG_PHASE', 'The robber cannot be moved now');
  if (state.phase.playerId !== actorId) ruleError('NOT_YOUR_TURN', 'It is not your turn');
  const player = getPlayer(state, actorId);
  const hex = state.board.hexes[hexId];
  if (!hex) ruleError('INVALID_PLACEMENT', 'Unknown hex');
  const hexCount = Object.keys(state.board.hexes).length;
  if (hexId === state.board.robberHex && hexCount > 1) {
    ruleError('INVALID_PLACEMENT', 'The robber must move to a different hex');
  }
  state.board.robberHex = hexId;
  emit(state, 'robberMoved', `${player.name} moved the robber`, actorId, { hexId });
  const candidates = robberCandidates(state, actorId, hexId);
  if (candidates.length === 0) {
    state.phase = { kind: 'turn', playerId: actorId, hasRolled: state.turn.hasRolled, devCardPlayed: state.turn.devCardPlayed, freeRoads: state.turn.freeRoads };
    emit(state, 'robberMoved', 'No player could be robbed', actorId, { hexId, candidates });
    return;
  }
  state.phase = {
    kind: 'steal',
    playerId: actorId,
    hexId,
    candidates,
    reason: state.phase.reason,
  };
}

function applySteal(state: GameState, actorId: PlayerId, targetPlayerId: PlayerId): void {
  if (state.phase.kind !== 'steal') ruleError('WRONG_PHASE', 'There is no robber steal pending');
  if (state.phase.playerId !== actorId) ruleError('NOT_YOUR_TURN', 'It is not your turn');
  if (!state.phase.candidates.includes(targetPlayerId)) {
    ruleError('INVALID_COMMAND', 'That player cannot be robbed from this hex');
  }
  const thief = getPlayer(state, actorId);
  const victim = getPlayer(state, targetPlayerId);
  const resource = stealRandomResource(state, actorId, targetPlayerId);
  if (resource) {
    emit(
      state,
      'resourceStolen',
      `${thief.name} stole 1 resource from ${victim.name}`,
      actorId,
      { victimId: targetPlayerId, resource },
      [actorId, targetPlayerId],
    );
  }
  state.phase = {
    kind: 'turn',
    playerId: actorId,
    hasRolled: state.turn.hasRolled,
    devCardPlayed: state.turn.devCardPlayed,
    freeRoads: state.turn.freeRoads,
  };
}

function applyEndTurn(state: GameState, actorId: PlayerId): void {
  requireTurn(state, actorId);
  if (!state.turn.hasRolled) ruleError('WRONG_PHASE', 'You must roll before ending your turn');
  const index = state.players.findIndex((player) => player.id === actorId);
  const next = state.players[(index + 1) % state.players.length];
  if (!next) ruleError('INVALID_COMMAND', 'No next player');
  const previous = getPlayer(state, actorId);
  emit(state, 'turnEnded', `${previous.name} ended their turn`, actorId);
  state.trades = [];
  state.turnNumber += 1;
  state.turn = {
    playerId: next.id,
    hasRolled: false,
    devCardPlayed: false,
    freeRoads: 0,
  };
  state.phase = {
    kind: 'turn',
    playerId: next.id,
    hasRolled: false,
    devCardPlayed: false,
    freeRoads: 0,
  };
  emit(state, 'turnStarted', `${next.name}'s turn`, next.id);
  maybeWin(state, next.id);
}

function applyCommandInternal(state: GameState, actorId: PlayerId, command: GameCommand): void {
  switch (command.type) {
    case 'placeSetupSettlement':
      applySetupSettlement(state, actorId, command.vertexId);
      return;
    case 'placeSetupRoad':
      applySetupRoad(state, actorId, command.edgeId);
      return;
    case 'rollDice':
      applyRollDice(state, actorId);
      return;
    case 'buildRoad':
      applyBuildRoad(state, actorId, command.edgeId);
      return;
    case 'buildSettlement':
      applyBuildSettlement(state, actorId, command.vertexId);
      return;
    case 'buildCity':
      applyBuildCity(state, actorId, command.vertexId);
      return;
    case 'buyDevCard':
      applyBuyDevCard(state, actorId);
      return;
    case 'playKnight':
      applyPlayKnight(state, actorId);
      return;
    case 'playRoadBuilding':
      applyPlayRoadBuilding(state, actorId);
      return;
    case 'playYearOfPlenty':
      applyPlayYearOfPlenty(state, actorId, command.resources);
      return;
    case 'playMonopoly':
      applyPlayMonopoly(state, actorId, command.resource);
      return;
    case 'maritimeTrade':
      applyMaritimeTrade(state, actorId, command.give, command.receive);
      return;
    case 'offerTrade':
      applyOfferTrade(state, actorId, command.offer, command.request, command.any);
      return;
    case 'respondTrade':
      applyRespondTrade(state, actorId, command.offerId, command.accept, command.choice);
      return;
    case 'confirmTrade':
      applyConfirmTrade(state, actorId, command.offerId, command.partnerId, command.choice);
      return;
    case 'cancelTrade':
      applyCancelTrade(state, actorId, command.offerId);
      return;
    case 'discard':
      applyDiscard(state, actorId, command.resources);
      return;
    case 'moveRobber':
      applyMoveRobber(state, actorId, command.hexId);
      return;
    case 'steal':
      applySteal(state, actorId, command.targetPlayerId);
      return;
    case 'endTurn':
      applyEndTurn(state, actorId);
      return;
    default: {
      const exhaustive: never = command;
      throw new RuleError('INVALID_COMMAND', `Unknown command: ${String(exhaustive)}`);
    }
  }
}

export function applyCommand(
  state: GameState,
  actorId: PlayerId,
  command: GameCommand,
): import('../model/types').CommandResult {
  if (state.phase.kind === 'gameOver') {
    return { ok: false, error: { code: 'GAME_OVER', message: 'The game is over' } };
  }
  const eventStart = state.log.length;
  try {
    const next = produce(state, (draft) => {
      applyCommandInternal(draft, actorId, command);
      reopenAcceptances(state, draft);
      assertInvariants(draft);
    });
    return { ok: true, state: next, events: next.log.slice(eventStart) };
  } catch (error) {
    if (error instanceof RuleError) {
      return { ok: false, error: { code: error.code, message: error.message } };
    }
    throw error;
  }
}
