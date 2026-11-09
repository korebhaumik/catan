import type {
  GameCommand,
  GameState,
  LegalHints,
  PlayerId,
  Resource,
} from '../model/types';
import { RESOURCES } from '../model/types';
import { canAfford } from '../model/resources';
import { findPlayableCard } from '../rules/development';
import {
  bestBankRatio,
  canPlaceRoad,
  canPlaceSettlement,
  canUpgradeToCity,
  COSTS,
  getCityCandidates,
  getRoadCandidates,
  getSettlementCandidates,
} from '../rules/placement';
import { canExecuteDomesticTrade, canOfferToActiveBot, isTradeResponder } from '../rules/trade';
import { discardAmountForHand, robberCandidates } from '../rules/production';

function currentTurnPlayer(state: GameState): PlayerId | null {
  return state.phase.kind === 'turn' ? state.phase.playerId : null;
}

export function getPlayableDevCardIds(state: GameState, playerId: PlayerId): string[] {
  if (state.phase.kind !== 'turn' || state.phase.playerId !== playerId) return [];
  if (state.turn.devCardPlayed) return [];
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return [];
  return player.devCards
    .filter((card) => card.type !== 'victoryPoint' && card.boughtOnTurn < state.turnNumber)
    .map((card) => card.id);
}

export function getLegalCommands(state: GameState, playerId: PlayerId): GameCommand[] {
  if (state.phase.kind === 'gameOver') return [];
  const commands: GameCommand[] = [];
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return commands;

  if (state.phase.kind === 'setup') {
    const setupPlayer = state.players[state.phase.seatIndex];
    if (!setupPlayer || setupPlayer.id !== playerId) return commands;
    if (state.phase.step === 'settlement') {
      for (const vertexId of getSettlementCandidates(state, playerId, { setup: true })) {
        commands.push({ type: 'placeSetupSettlement', vertexId });
      }
    } else {
      for (const edgeId of getRoadCandidates(state, playerId, {
        setup: true,
        setupVertex: state.phase.lastSettlement,
      })) {
        commands.push({ type: 'placeSetupRoad', edgeId });
      }
    }
    return commands;
  }

  if (state.phase.kind === 'discard') {
    return commands;
  }

  if (state.phase.kind === 'robber') {
    if (state.phase.playerId !== playerId) return commands;
    for (const hexId of Object.keys(state.board.hexes)) {
      if (hexId === state.board.robberHex) continue;
      commands.push({ type: 'moveRobber', hexId });
    }
    return commands;
  }

  if (state.phase.kind === 'steal') {
    if (state.phase.playerId !== playerId) return commands;
    for (const targetPlayerId of state.phase.candidates) {
      commands.push({ type: 'steal', targetPlayerId });
    }
    return commands;
  }

  if (state.phase.kind === 'turn' && state.trade && isTradeResponder(state, playerId)) {
    commands.push({ type: 'respondTrade', offerId: state.trade.id, accept: false });
    if (canExecuteDomesticTrade(state, state.trade.offer, state.trade.request, state.trade.proposer, playerId)) {
      commands.push({ type: 'respondTrade', offerId: state.trade.id, accept: true });
    }
  }

  if (state.phase.kind !== 'turn' || state.phase.playerId !== playerId) {
    if (state.phase.kind === 'turn' && state.trade?.proposer === playerId) {
      commands.push({ type: 'cancelTrade', offerId: state.trade.id });
    }
    return commands;
  }

  if (!state.turn.hasRolled) {
    commands.push({ type: 'rollDice' });
    if (state.turn.freeRoads > 0) {
      for (const edgeId of getRoadCandidates(state, playerId, { setup: false })) {
        commands.push({ type: 'buildRoad', edgeId });
      }
    }
  } else {
    const canBuildRoad = state.turn.freeRoads > 0 || canAfford(player.resources, { ...COSTS.road });
    if (canBuildRoad) {
      for (const edgeId of getRoadCandidates(state, playerId, { setup: false })) {
        commands.push({ type: 'buildRoad', edgeId });
      }
    }
    if (canAfford(player.resources, { ...COSTS.settlement })) {
      for (const vertexId of getSettlementCandidates(state, playerId, { setup: false })) {
        commands.push({ type: 'buildSettlement', vertexId });
      }
    }
    if (canAfford(player.resources, { ...COSTS.city })) {
      for (const vertexId of getCityCandidates(state, playerId)) {
        commands.push({ type: 'buildCity', vertexId });
      }
    }
    if (state.devDeck.length > 0 && canAfford(player.resources, { ...COSTS.devCard })) {
      commands.push({ type: 'buyDevCard' });
    }
    for (const give of RESOURCES) {
      const ratio = bestBankRatio(state, playerId, give);
      if (player.resources[give] < ratio) continue;
      for (const receive of RESOURCES) {
        if (receive === give) continue;
        if (state.bank[receive] < 1) continue;
        commands.push({ type: 'maritimeTrade', give, receive });
      }
    }
    commands.push({ type: 'endTurn' });
  }

  if (state.turn.freeRoads > 0) {
    for (const edgeId of getRoadCandidates(state, playerId, { setup: false })) {
      if (!commands.some((command) => command.type === 'buildRoad' && command.edgeId === edgeId)) {
        commands.push({ type: 'buildRoad', edgeId });
      }
    }
  }

  if (!state.turn.devCardPlayed) {
    if (findPlayableCard(state, playerId, 'knight')) commands.push({ type: 'playKnight' });
    if (findPlayableCard(state, playerId, 'roadBuilding')) commands.push({ type: 'playRoadBuilding' });
  }

  if (state.trade && state.trade.proposer === playerId) {
    commands.push({ type: 'cancelTrade', offerId: state.trade.id });
  }

  return commands;
}

export function getLegalHints(state: GameState, viewerId: PlayerId | null): LegalHints {
  const commands = viewerId ? getLegalCommands(state, viewerId) : [];
  const emptyHints: LegalHints = {
    commands,
    build: { roads: [], settlements: [], cities: [] },
    setup: { settlements: [], roads: [] },
    robberHexes: [],
    stealTargets: [],
    discardAmount: null,
    playableDevCardIds: [],
    canRespondToTrade: false,
  };

  if (!viewerId) return emptyHints;
  const player = state.players.find((candidate) => candidate.id === viewerId);
  if (!player) return emptyHints;

  if (state.phase.kind === 'setup') {
    const setupPlayer = state.players[state.phase.seatIndex];
    if (setupPlayer?.id === viewerId) {
      if (state.phase.step === 'settlement') {
        emptyHints.setup.settlements = getSettlementCandidates(state, viewerId, { setup: true });
      } else {
        emptyHints.setup.roads = getRoadCandidates(state, viewerId, {
          setup: true,
          setupVertex: state.phase.lastSettlement,
        });
      }
    }
  }

  if (state.phase.kind === 'discard') {
    emptyHints.discardAmount = state.phase.pending[viewerId] ?? null;
  }

  if (state.phase.kind === 'robber' && state.phase.playerId === viewerId) {
    emptyHints.robberHexes = Object.keys(state.board.hexes).filter(
      (hexId) => hexId !== state.board.robberHex,
    );
  }

  if (state.phase.kind === 'steal' && state.phase.playerId === viewerId) {
    emptyHints.stealTargets = [...state.phase.candidates];
  }

  if (state.phase.kind === 'turn' && state.phase.playerId === viewerId) {
    if (state.turn.hasRolled || state.turn.freeRoads > 0) {
      const canBuildRoad = state.turn.freeRoads > 0 || canAfford(player.resources, { ...COSTS.road });
      if (canBuildRoad) {
        emptyHints.build.roads = getRoadCandidates(state, viewerId, { setup: false });
      }
    }
    if (state.turn.hasRolled) {
      if (canAfford(player.resources, { ...COSTS.settlement })) {
        emptyHints.build.settlements = getSettlementCandidates(state, viewerId, { setup: false });
      }
      if (canAfford(player.resources, { ...COSTS.city })) {
        emptyHints.build.cities = getCityCandidates(state, viewerId);
      }
    }
    emptyHints.playableDevCardIds = getPlayableDevCardIds(state, viewerId);
  }

  if (state.phase.kind === 'turn' && isTradeResponder(state, viewerId)) {
    emptyHints.canRespondToTrade = true;
  }

  return emptyHints;
}

export function canPlayerAct(state: GameState, playerId: PlayerId): boolean {
  if (state.phase.kind === 'gameOver') return false;
  if (state.phase.kind === 'setup') return state.players[state.phase.seatIndex]?.id === playerId;
  if (state.phase.kind === 'discard') return state.phase.pending[playerId] !== undefined;
  if (state.phase.kind === 'robber' || state.phase.kind === 'steal') {
    return state.phase.playerId === playerId;
  }
  return state.phase.playerId === playerId || isTradeResponder(state, playerId) ||
    state.trade?.proposer === playerId || canOfferToActiveBot(state, playerId);
}

export function getDiscardAmount(state: GameState, playerId: PlayerId): number {
  if (state.phase.kind === 'discard') return state.phase.pending[playerId] ?? 0;
  return discardAmountForHand(state, playerId);
}

export function getRobberTargets(state: GameState, playerId: PlayerId, hexId: string): PlayerId[] {
  return robberCandidates(state, playerId, hexId);
}

export function getTradeValue(offer: Record<Resource, number>, request: Record<Resource, number>): number {
  return RESOURCES.reduce(
    (total, resource) => total + offer[resource] - request[resource],
    0,
  );
}
