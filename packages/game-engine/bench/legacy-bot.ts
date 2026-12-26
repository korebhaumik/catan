// Frozen pre-CAT-8 policy, including its historical hidden-information behavior.
import type { GameCommand, GameState, PlayerId, Resource, ResourceMap } from '../src/model/types';
import { RESOURCES } from '../src/model/types';
import { emptyResources, resourceTotal } from '../src/model/resources';
import { getLegalCommands, getPlayableDevCardIds } from '../src/engine/legal';
import { getSettlementCandidates, getRoadCandidates } from '../src/rules/placement';
import { discardAmountForHand, robberCandidates } from '../src/rules/production';

type RandomFn = () => number;

function pickRandom<T>(values: T[], random: RandomFn): T | null {
  if (values.length === 0) return null;
  return values[Math.floor(random() * values.length)] ?? null;
}

function randomDiscard(
  state: GameState,
  playerId: PlayerId,
  random: RandomFn,
): Partial<ResourceMap> | null {
  if (state.phase.kind !== 'discard') return null;
  const amount = state.phase.pending[playerId];
  if (amount === undefined) return null;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return null;
  const pool: Resource[] = [];
  for (const resource of RESOURCES) {
    for (let index = 0; index < player.resources[resource]; index += 1) pool.push(resource);
  }
  const chosen: Partial<ResourceMap> = emptyResources();
  for (let index = 0; index < amount; index += 1) {
    const pickIndex = Math.floor(random() * pool.length);
    const resource = pool.splice(pickIndex, 1)[0];
    if (!resource) continue;
    chosen[resource] = (chosen[resource] ?? 0) + 1;
  }
  return chosen;
}

function chooseRobberHex(state: GameState, playerId: PlayerId, random: RandomFn): string | null {
  if (state.phase.kind !== 'robber') return null;
  const hexes = Object.keys(state.board.hexes).filter((hexId) => hexId !== state.board.robberHex);
  const scored = hexes.map((hexId) => ({
    hexId,
    score: robberCandidates(state, playerId, hexId).length,
  }));
  const best = Math.max(0, ...scored.map((entry) => entry.score));
  const top = scored.filter((entry) => entry.score === best).map((entry) => entry.hexId);
  return pickRandom(top, random) ?? pickRandom(hexes, random);
}

function chooseStealTarget(state: GameState, playerId: PlayerId, random: RandomFn): PlayerId | null {
  if (state.phase.kind !== 'steal') return null;
  const candidates = state.phase.candidates
    .map((targetId) => {
      const target = state.players.find((player) => player.id === targetId);
      return { targetId, cards: target ? resourceTotal(target.resources) : 0 };
    })
    .sort((left, right) => right.cards - left.cards);
  return pickRandom(candidates.slice(0, 2).map((entry) => entry.targetId), random);
}

function chooseYearOfPlentyResources(
  state: GameState,
  playerId: PlayerId,
  random: RandomFn,
): [Resource, Resource] | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return null;
  const available = RESOURCES.filter((resource) => state.bank[resource] > 0);
  if (available.length === 0) return null;
  const first = pickRandom(available, random);
  if (!first) return null;
  const second = available.filter((resource) => resource !== first || state.bank[resource] > 1);
  return [first, pickRandom(second, random) ?? first];
}

function chooseMonopolyResource(state: GameState, playerId: PlayerId): Resource {
  let best: Resource = 'wood';
  let bestCount = -1;
  for (const resource of RESOURCES) {
    const count = state.players
      .filter((player) => player.id !== playerId)
      .reduce((total, player) => total + player.resources[resource], 0);
    if (count > bestCount) {
      best = resource;
      bestCount = count;
    }
  }
  return best;
}

function chooseTradeResponse(state: GameState, playerId: PlayerId): GameCommand | null {
  const trade = state.trades[0];
  if (!trade || trade.proposer === playerId) return null;
  const commands = getLegalCommands(state, playerId);
  const accept = commands.find(
    (command): command is Extract<GameCommand, { type: 'respondTrade' }> =>
      command.type === 'respondTrade' && command.accept,
  );
  const decline = commands.find(
    (command): command is Extract<GameCommand, { type: 'respondTrade' }> =>
      command.type === 'respondTrade' && !command.accept,
  );
  if (!accept) return decline ?? null;
  const offerValue = resourceTotal(trade.offer);
  const requestValue = resourceTotal(trade.request);
  if (offerValue >= requestValue) return accept;
  return decline ?? null;
}

export function chooseBotCommand(
  state: GameState,
  playerId: PlayerId,
  random: RandomFn = Math.random,
): GameCommand | null {
  if (state.phase.kind === 'gameOver') return null;
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return null;

  if (state.phase.kind === 'setup') {
    const setupPlayer = state.players[state.phase.seatIndex];
    if (!setupPlayer || setupPlayer.id !== playerId) return null;
    if (state.phase.step === 'settlement') {
      const candidate = pickRandom(getSettlementCandidates(state, playerId, { setup: true }), random);
      return candidate ? { type: 'placeSetupSettlement', vertexId: candidate } : null;
    }
    const candidate = pickRandom(
      getRoadCandidates(state, playerId, { setup: true, setupVertex: state.phase.lastSettlement }),
      random,
    );
    return candidate ? { type: 'placeSetupRoad', edgeId: candidate } : null;
  }

  if (state.phase.kind === 'discard') {
    const discard = randomDiscard(state, playerId, random);
    return discard ? { type: 'discard', resources: discard } : null;
  }

  if (state.phase.kind === 'robber') {
    const hexId = chooseRobberHex(state, playerId, random);
    return hexId ? { type: 'moveRobber', hexId } : null;
  }

  if (state.phase.kind === 'steal') {
    const targetPlayerId = chooseStealTarget(state, playerId, random);
    return targetPlayerId ? { type: 'steal', targetPlayerId } : null;
  }

  if (state.phase.kind !== 'turn') return null;

  if (state.trades[0] && state.trades[0].proposer !== playerId && !state.trades[0].responses[playerId]) {
    const response = chooseTradeResponse(state, playerId);
    if (response) return response;
  }
  if (state.phase.playerId !== playerId) return null;

  if (!state.turn.hasRolled) {
    return { type: 'rollDice' };
  }

  const commands = getLegalCommands(state, playerId);
  const byType = (type: GameCommand['type']): GameCommand[] =>
    commands.filter((command) => command.type === type);

  if (state.turn.freeRoads > 0) {
    const road = pickRandom(byType('buildRoad'), random);
    if (road) return road;
  }

  const city = pickRandom(byType('buildCity'), random);
  if (city) return city;
  const settlement = pickRandom(byType('buildSettlement'), random);
  if (settlement) return settlement;
  const road = pickRandom(byType('buildRoad'), random);
  if (road) return road;

  const playableIds = getPlayableDevCardIds(state, playerId);
  const playableCards = player.devCards.filter((card) => playableIds.includes(card.id));
  if (playableCards.length > 0) {
    const card = pickRandom(playableCards, random);
    if (card) {
      switch (card.type) {
        case 'knight':
          return { type: 'playKnight' };
        case 'roadBuilding':
          return { type: 'playRoadBuilding' };
        case 'yearOfPlenty': {
          const resources = chooseYearOfPlentyResources(state, playerId, random);
          return resources ? { type: 'playYearOfPlenty', resources } : null;
        }
        case 'monopoly':
          return { type: 'playMonopoly', resource: chooseMonopolyResource(state, playerId) };
        case 'victoryPoint':
          break;
      }
    }
  }

  const buy = pickRandom(byType('buyDevCard'), random);
  if (buy) return buy;

  return { type: 'endTurn' };
}

export function chooseBotDiscard(state: GameState, playerId: PlayerId): Partial<ResourceMap> | null {
  return randomDiscard(state, playerId, Math.random);
}

export function botDiscardAmount(state: GameState, playerId: PlayerId): number {
  return discardAmountForHand(state, playerId);
}
