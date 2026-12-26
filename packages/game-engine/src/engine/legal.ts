import type {
  GameCommand,
  GameState,
  LegalHints,
  PlayerId,
} from '../model/types';
import { RESOURCES } from '../model/types';
import { canAfford } from '../model/resources';
import { findPlayableCard } from '../rules/development';
import {
  bestBankRatio,
  COSTS,
  getCityCandidates,
  getRoadCandidates,
  getSettlementCandidates,
} from '../rules/placement';
import { canExecuteDomesticTrade, isTradeResponder, tradeTerms } from '../rules/trade';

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

  if (state.phase.kind === 'turn') {
    for (const trade of state.trades) {
      if (!isTradeResponder(state, trade, playerId)) continue;
      commands.push({ type: 'respondTrade', offerId: trade.id, accept: false });
      // Only the responder's own hand matters here. Whether the proposer can still pay stays private.
      // An offer with "any" cards needs the responder to name them, so it is not listed as one move.
      if (!trade.any && canAfford(player.resources, trade.request)) {
        commands.push({ type: 'respondTrade', offerId: trade.id, accept: true });
      }
    }
  }

  if (state.phase.kind !== 'turn' || state.phase.playerId !== playerId) {
    if (state.phase.kind === 'turn') pushProposerTradeCommands(state, playerId, commands);
    return commands;
  }

  if (!state.turn.hasRolled) {
    commands.push({ type: 'rollDice' });
    if (state.config.allowTradeBeforeRoll) {
      for (const give of RESOURCES) {
        const ratio = bestBankRatio(state, playerId, give);
        if (player.resources[give] < ratio) continue;
        for (const receive of RESOURCES) {
          if (receive === give || state.bank[receive] < 1) continue;
          commands.push({ type: 'maritimeTrade', give, receive });
        }
      }
    }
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

  pushProposerTradeCommands(state, playerId, commands);

  return commands;
}

function pushProposerTradeCommands(state: GameState, playerId: PlayerId, commands: GameCommand[]): void {
  for (const trade of state.trades) {
    if (trade.proposer !== playerId) continue;
    for (const player of state.players) {
      if (trade.responses[player.id] !== 'accepted' || !isTradeResponder(state, trade, player.id)) continue;
      const choice = trade.choices?.[player.id];
      const { offer, request } = tradeTerms(trade, choice);
      if (canExecuteDomesticTrade(state, offer, request, trade.proposer, player.id)) {
        commands.push({ type: 'confirmTrade', offerId: trade.id, partnerId: player.id, ...(choice ? { choice } : {}) });
      }
    }
    commands.push({ type: 'cancelTrade', offerId: trade.id });
  }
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

  if (state.phase.kind === 'turn' && state.trades.some((trade) => isTradeResponder(state, trade, viewerId))) {
    emptyHints.canRespondToTrade = true;
  }

  return emptyHints;
}
