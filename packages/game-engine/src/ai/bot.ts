import type { GameCommand, GameState, PlayerId, Resource, ResourceMap, TradeOffer } from '../model/types';
import { RESOURCES } from '../model/types';
import { canAfford, emptyResources, resourceTotal } from '../model/resources';
import { getLegalCommands, getPlayableDevCardIds } from '../engine/legal';
import { bestBankRatio, getRoadCandidates, getSettlementCandidates } from '../rules/placement';
import { discardAmountForHand } from '../rules/production';
import { isTradeResponder, tradeTerms } from '../rules/trade';
import { calculatePublicVictoryPoints, calculateVictoryPoints } from '../rules/scoring';
import { createRng, nextFloat } from '../rng';
import {
  chooseGoal,
  expansionSites,
  pips,
  playerProduction,
  siteValue,
  waitCost,
} from './strategy';

type RandomFn = () => number;

function best<T>(values: T[], score: (value: T) => number, random: RandomFn): T | null {
  let top: T[] = [];
  let highest = -Infinity;
  for (const value of values) {
    const rating = score(value);
    if (rating > highest + 1e-8) {
      highest = rating;
      top = [value];
    } else if (Math.abs(rating - highest) < 1e-8) top.push(value);
  }
  return top[Math.min(top.length - 1, Math.floor(random() * top.length))] ?? null;
}

function robberValue(state: GameState, playerId: PlayerId, hexId: string): number {
  const hex = state.board.hexes[hexId]!;
  let score = 0;
  let canSteal = false;
  for (const [id, building] of Object.entries(state.board.buildings)) {
    if (!state.board.vertices[id]!.hexes.includes(hexId)) continue;
    const amount = (building.kind === 'city' ? 2 : 1) * pips(hex.token);
    if (building.playerId === playerId) score -= amount * 4;
    else {
      const points = calculatePublicVictoryPoints(state, building.playerId);
      score += amount * (1 + points / 3);
      const opponent = state.players.find((p) => p.id === building.playerId)!;
      if (resourceTotal(opponent.resources) > 0 && (!state.config.friendlyRobber || points > 2))
        canSteal = true;
    }
  }
  return score + (canSteal ? 3 : 0);
}

function roadValue(state: GameState, playerId: PlayerId, edgeId: string): number {
  const production = playerProduction(state, playerId);
  const next = {
    ...state,
    board: {
      ...state.board,
      roads: { ...state.board.roads, [edgeId]: playerId },
    },
  };
  const before = new Map(
    expansionSites(state, playerId).map((site) => [site.vertexId, site.path.length]),
  );
  const sites = expansionSites(next, playerId);
  return Math.max(
    0,
    ...sites.map(
      (site) =>
        siteValue(state, site.vertexId, production) *
        (1 / (1 + site.path.length * 2) -
          (before.has(site.vertexId) ? 1 / (1 + before.get(site.vertexId)! * 2) : 0)),
    ),
  );
}

export function chooseBotDiscard(
  state: GameState,
  playerId: PlayerId,
): Partial<ResourceMap> | null {
  if (state.phase.kind !== 'discard' || state.phase.pending[playerId] === undefined) return null;
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return null;
  const hand = { ...player.resources };
  const discard = emptyResources();
  const goal = chooseGoal(state, playerId, hand);
  const production = playerProduction(state, playerId);
  for (let i = 0; i < state.phase.pending[playerId]!; i += 1) {
    const resource = RESOURCES.filter((r) => hand[r] > 0).sort((a, b) => {
      const value = (r: Resource) =>
        (hand[r] > (goal?.cost[r] ?? 0) ? 0 : 10) + 1 / (1 + production[r]) - hand[r] * 0.01;
      return value(a) - value(b);
    })[0];
    if (!resource) return null;
    hand[resource] -= 1;
    discard[resource] += 1;
  }
  return discard;
}

/** Name the cards for a "?" one at a time: take what the plan needs most, give what it needs least. */
function chooseTradeCards(
  trade: TradeOffer,
  hand: ResourceMap,
  delay: (hand: ResourceMap) => number,
  random: RandomFn,
): ResourceMap | undefined {
  if (!trade.any) return undefined;
  const receiving = trade.any.side === 'offer';
  const after = { ...hand };
  for (const r of RESOURCES) after[r] += trade.offer[r] - trade.request[r];
  const choice = emptyResources();
  for (let i = 0; i < trade.any.count; i += 1) {
    const resource = best(
      RESOURCES.filter((r) => receiving ? trade.request[r] === 0 : trade.offer[r] === 0 && after[r] > 0),
      (r) => -delay({ ...after, [r]: after[r] + (receiving ? 1 : -1) }) + (receiving ? 0 : after[r] * 1e-3),
      random,
    );
    if (!resource) return undefined;
    after[resource] += receiving ? 1 : -1;
    choice[resource] += 1;
  }
  return choice;
}

export function chooseBotCommand(
  state: GameState,
  playerId: PlayerId,
  random?: RandomFn,
): GameCommand | null {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || state.phase.kind === 'gameOver') return null;
  // Local and server callers share deterministic tie-breaking without consuming game dice RNG.
  const rng = createRng(`${state.seed}:bot:${playerId}:${state.seq}`);
  const tie = random ?? (() => nextFloat(rng));
  if (state.phase.kind === 'setup') {
    if (state.players[state.phase.seatIndex]?.id !== playerId) return null;
    if (state.phase.step === 'settlement') {
      const production = playerProduction(state, playerId);
      const vertexId = best(
        getSettlementCandidates(state, playerId, { setup: true }),
        (id) => {
          const next = {
            ...state,
            board: {
              ...state.board,
              buildings: {
                ...state.board.buildings,
                [id]: { playerId, kind: 'settlement' as const },
              },
            },
          };
          const expansion = Math.max(
            0,
            ...expansionSites(next, playerId, 2)
              .filter((site) => site.path.length > 0)
              .map((site) => siteValue(state, site.vertexId, production) / (site.path.length + 1)),
          );
          return siteValue(state, id, production) + expansion * 0.2;
        },
        tie,
      );
      return vertexId ? { type: 'placeSetupSettlement', vertexId } : null;
    }
    const roads = getRoadCandidates(state, playerId, {
      setup: true,
      setupVertex: state.phase.lastSettlement,
    });
    const edgeId = best(roads, (id) => roadValue(state, playerId, id), tie);
    return edgeId ? { type: 'placeSetupRoad', edgeId } : null;
  }
  if (state.phase.kind === 'discard') {
    const resources = chooseBotDiscard(state, playerId);
    return resources ? { type: 'discard', resources } : null;
  }
  if (state.phase.kind === 'robber') {
    if (state.phase.playerId !== playerId) return null;
    const hexId = best(
      Object.keys(state.board.hexes).filter((id) => id !== state.board.robberHex),
      (id) => robberValue(state, playerId, id),
      tie,
    );
    return hexId ? { type: 'moveRobber', hexId } : null;
  }
  if (state.phase.kind === 'steal') {
    if (state.phase.playerId !== playerId) return null;
    const targetPlayerId = best(
      state.phase.candidates,
      (id) =>
        calculatePublicVictoryPoints(state, id) * 2 +
        Math.min(5, resourceTotal(state.players.find((p) => p.id === id)!.resources)) * 0.2,
      tie,
    );
    return targetPlayerId ? { type: 'steal', targetPlayerId } : null;
  }
  if (state.phase.kind !== 'turn') return null;
  const commands = getLegalCommands(state, playerId);
  if (
    state.phase.playerId === playerId &&
    state.turn.hasRolled &&
    calculateVictoryPoints(state, playerId) >= state.config.victoryPoints - 1
  ) {
    // Our own private points are known: take an immediate win before planning or playing cards.
    const winningBuild = commands.find((c) => c.type === 'buildCity' || c.type === 'buildSettlement');
    if (winningBuild) return winningBuild;
  }
  const goal = chooseGoal(state, playerId, player.resources);
  const production = playerProduction(state, playerId);
  const delay = (hand: ResourceMap) =>
    goal ? waitCost(state, playerId, hand, goal.cost, production) : 0;
  // Answer one offer at a time. A completed trade reopens this bot's other acceptances, so each
  // answer is judged against the hand it would really pay from.
  const trade = state.trades.find((candidate) =>
    isTradeResponder(state, candidate, playerId) && !candidate.responses[playerId]);
  if (trade) {
    const choice = chooseTradeCards(trade, player.resources, delay, tie);
    const terms = tradeTerms(trade, choice);
    const payable = (!trade.any || choice !== undefined) && canAfford(player.resources, terms.request);
    const hand = { ...player.resources };
    for (const r of RESOURCES) hand[r] += terms.offer[r] - terms.request[r];
    // Demand progress toward our plan and avoid feeding a player on the verge of winning.
    const helps =
      delay(hand) < delay(player.resources) &&
      calculatePublicVictoryPoints(state, trade.proposer) < state.config.victoryPoints - 2 &&
      resourceTotal(terms.offer) >= resourceTotal(terms.request);
    return payable && helps
      ? { type: 'respondTrade', offerId: trade.id, accept: true, ...(choice ? { choice } : {}) }
      : { type: 'respondTrade', offerId: trade.id, accept: false };
  }
  if (state.phase.playerId !== playerId) return null;
  if (state.turn.freeRoads > 0) {
    const roads = commands.filter(
      (c): c is Extract<GameCommand, { type: 'buildRoad' }> => c.type === 'buildRoad',
    );
    const road = best(roads, (c) => roadValue(state, playerId, c.edgeId), tie);
    if (road) return road;
  }
  const playableIds = getPlayableDevCardIds(state, playerId);
  const playable = new Set(
    player.devCards.filter((card) => playableIds.includes(card.id)).map((card) => card.type),
  );
  const currentRobber = robberValue(state, playerId, state.board.robberHex);
  if (playable.has('knight') && (currentRobber < 0 || state.awards.largestArmy !== playerId))
    return { type: 'playKnight' };
  if (!state.turn.hasRolled) return { type: 'rollDice' };

  if (goal) {
    if (playable.has('roadBuilding') && goal.command.type === 'buildRoad')
      return { type: 'playRoadBuilding' };
    const build = commands.find((c) => JSON.stringify(c) === JSON.stringify(goal.command));
    if (build) return build;
    if (playable.has('yearOfPlenty')) {
      const pairs = RESOURCES.flatMap((a) => RESOURCES.map((b) => [a, b] as [Resource, Resource]))
        .filter(([a, b]) => state.bank[a] > 0 && state.bank[b] >= (a === b ? 2 : 1));
      const resources = best(
        pairs,
        ([a, b]) => {
          const hand = { ...player.resources };
          hand[a] += 1;
          hand[b] += 1;
          return -delay(hand);
        },
        tie,
      );
      if (resources) {
        const hand = { ...player.resources };
        for (const r of resources) hand[r] += 1;
        if (delay(hand) < delay(player.resources)) return { type: 'playYearOfPlenty', resources };
      }
    }
    if (playable.has('monopoly')) {
      // Estimate from public production and total hand sizes; never inspect hand composition.
      const estimates = Object.fromEntries(
        RESOURCES.map((r) => [
          r,
          state.players
            .filter((p) => p.id !== playerId)
            .reduce((sum, p) => {
              const income = playerProduction(state, p.id);
              return (
                sum +
                (resourceTotal(p.resources) * (income[r] + 1)) /
                  (RESOURCES.length + resourceTotal(income))
              );
            }, 0),
        ]),
      ) as ResourceMap;
      const resource = best(
        [...RESOURCES],
        (r) => estimates[r] * (player.resources[r] < goal.cost[r] ? 1.5 : 1),
        tie,
      );
      if (resource && estimates[resource] >= 2) return { type: 'playMonopoly', resource };
    }
    const trades = commands
      .filter(
        (c): c is Extract<GameCommand, { type: 'maritimeTrade' }> => c.type === 'maritimeTrade',
      )
      .filter(
        (c) =>
          player.resources[c.give] - bestBankRatio(state, playerId, c.give) >= goal.cost[c.give],
      );
    const exchange = best(
      trades,
      (c) => {
        const hand = { ...player.resources };
        hand[c.give] -= bestBankRatio(state, playerId, c.give);
        hand[c.receive] += 1;
        return delay(player.resources) - delay(hand);
      },
      tie,
    );
    if (exchange) {
      const hand = { ...player.resources };
      hand[exchange.give] -= bestBankRatio(state, playerId, exchange.give);
      hand[exchange.receive] += 1;
      if (delay(hand) < delay(player.resources) - 1e-8) return exchange;
    }
  }
  return { type: 'endTurn' };
}

export function botDiscardAmount(state: GameState, playerId: PlayerId): number {
  return discardAmountForHand(state, playerId);
}
