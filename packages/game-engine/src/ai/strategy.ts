import type { GameCommand, GameState, PlayerId, ResourceMap } from '../model/types';
import { RESOURCES } from '../model/types';
import { emptyResources } from '../model/resources';
import { TERRAIN_RESOURCE } from '../board/topology';
import {
  PIECE_LIMITS,
  COSTS,
  bestBankRatio,
  countPlayerRoads,
  getCityCandidates,
  getSettlementCandidates,
  vertexHasAdjacentBuilding,
} from '../rules/placement';
import { calculateVictoryPoints, longestRoadLength } from '../rules/scoring';

export const pips = (token: number | null): number =>
  token === null ? 0 : Math.max(0, 6 - Math.abs(7 - token));

export function vertexProduction(state: GameState, vertexId: string): ResourceMap {
  const production = emptyResources();
  for (const hexId of state.board.vertices[vertexId]!.hexes) {
    const hex = state.board.hexes[hexId]!;
    if (hex.terrain !== 'desert') production[TERRAIN_RESOURCE[hex.terrain]] += pips(hex.token);
  }
  return production;
}

export function playerProduction(state: GameState, playerId: PlayerId): ResourceMap {
  const production = emptyResources();
  for (const [vertexId, building] of Object.entries(state.board.buildings)) {
    if (building.playerId !== playerId) continue;
    const site = vertexProduction(state, vertexId);
    for (const resource of RESOURCES)
      production[resource] += site[resource] * (building.kind === 'city' ? 2 : 1);
  }
  return production;
}

export function siteValue(state: GameState, vertexId: string, production: ResourceMap): number {
  const site = vertexProduction(state, vertexId);
  // Wheat and ore support both cities and development; new resource access is valuable.
  return RESOURCES.reduce(
    (value, resource) =>
      value +
      site[resource] *
        ((resource === 'wheat' || resource === 'ore' ? 1.25 : 1) + 3 / (3 + production[resource])),
    0,
  );
}

export interface Expansion {
  vertexId: string;
  path: string[];
}

// Multi-source shortest paths from the public road network. Enemy buildings block travel.
// Never route through another player's road, or through an unbuildable terminal site.
export function expansionSites(state: GameState, playerId: PlayerId, maxRoads = 3): Expansion[] {
  const board = state.board;
  const paths = new Map<string, string[]>();
  for (const [id, building] of Object.entries(board.buildings)) {
    if (building.playerId === playerId) paths.set(id, []);
  }
  for (const [id, owner] of Object.entries(board.roads)) {
    if (owner !== playerId) continue;
    const edge = board.edges[id]!;
    for (const vertex of [edge.v1, edge.v2]) {
      if (!board.buildings[vertex] || board.buildings[vertex]!.playerId === playerId)
        paths.set(vertex, []);
    }
  }
  const queue = [...paths.keys()];
  for (let index = 0; index < queue.length; index += 1) {
    const vertexId = queue[index]!;
    const path = paths.get(vertexId)!;
    if (board.buildings[vertexId] && board.buildings[vertexId]!.playerId !== playerId) continue;
    for (const edgeId of board.vertices[vertexId]!.edges) {
      const owner = board.roads[edgeId];
      if (owner && owner !== playerId) continue;
      const edge = board.edges[edgeId]!;
      const next = edge.v1 === vertexId ? edge.v2 : edge.v1;
      const nextPath = owner === playerId ? path : [...path, edgeId];
      if (
        nextPath.length > maxRoads ||
        (paths.has(next) && paths.get(next)!.length <= nextPath.length)
      )
        continue;
      paths.set(next, nextPath);
      queue.push(next);
    }
  }
  return [...paths]
    .filter(([id]) => !board.buildings[id] && !vertexHasAdjacentBuilding(board, id))
    .map(([vertexId, path]) => ({ vertexId, path }));
}

export interface Goal {
  command: GameCommand;
  cost: ResourceMap;
  value: number;
}

export function waitCost(
  state: GameState,
  playerId: PlayerId,
  hand: ResourceMap,
  cost: ResourceMap,
  production: ResourceMap,
): number {
  const total = RESOURCES.reduce((sum, resource) => sum + production[resource], 0);
  return RESOURCES.reduce(
    (sum, resource) =>
      sum +
      (Math.max(0, cost[resource] - hand[resource]) * 12) /
        (1 + production[resource] + total / (bestBankRatio(state, playerId, resource) * 5)),
    0,
  );
}

export function chooseGoal(state: GameState, playerId: PlayerId, hand: ResourceMap): Goal | null {
  const production = playerProduction(state, playerId);
  const goals: Goal[] = [];
  for (const vertexId of getCityCandidates(state, playerId)) {
    goals.push({
      command: { type: 'buildCity', vertexId },
      cost: { ...COSTS.city },
      value: 8 + siteValue(state, vertexId, production) * 0.65,
    });
  }
  const sites = getSettlementCandidates(state, playerId, { setup: true });
  const roadsLeft = PIECE_LIMITS.roads - countPlayerRoads(state.board, playerId);
  const allowed = new Set(sites);
  for (const site of expansionSites(state, playerId)) {
    if (!allowed.has(site.vertexId) || site.path.length > roadsLeft) continue;
    const cost = { ...COSTS.settlement };
    cost.wood += site.path.length;
    cost.brick += site.path.length;
    goals.push({
      command: site.path.length
        ? { type: 'buildRoad', edgeId: site.path[0]! }
        : { type: 'buildSettlement', vertexId: site.vertexId },
      cost,
      value:
        (9 + siteValue(state, site.vertexId, production) * 0.7) / (1 + site.path.length * 0.22),
    });
  }
  if (state.devDeck.length > 0) {
    const player = state.players.find((entry) => entry.id === playerId)!;
    const army = state.awards.largestArmy;
    const competingArmy = Math.max(
      2,
      ...state.players.filter((entry) => entry.id !== playerId).map((entry) => entry.knightsPlayed),
    );
    goals.push({
      command: { type: 'buyDevCard' },
      cost: { ...COSTS.devCard },
      value: 4 + (army !== playerId && player.knightsPlayed >= competingArmy - 1 ? 3 : 0),
    });
  }
  // At crowded tables a short extension can still earn two points.
  const length = longestRoadLength(state, playerId);
  const target = Math.max(
    4,
    ...state.players.filter((p) => p.id !== playerId).map((p) => longestRoadLength(state, p.id)),
  );
  if (state.awards.longestRoad !== playerId && length >= target - 1) {
    for (const [edgeId, edge] of Object.entries(state.board.edges)) {
      if (state.board.roads[edgeId] || roadsLeft === 0) continue;
      const board = {
        ...state.board,
        roads: { ...state.board.roads, [edgeId]: playerId },
      };
      const next = { ...state, board };
      if (longestRoadLength(next, playerId) <= length) continue;
      const connected = [edge.v1, edge.v2].some(
        (id) =>
          !state.board.buildings[id] &&
          state.board.vertices[id]!.edges.some((e) => state.board.roads[e] === playerId),
      );
      if (connected)
        goals.push({
          command: { type: 'buildRoad', edgeId },
          cost: { ...COSTS.road },
          value: length >= target ? 15 : 5,
        });
    }
  }
  const winning = calculateVictoryPoints(state, playerId) >= state.config.victoryPoints - 1;
  return (
    goals.sort((a, b) => {
      const score = (goal: Goal) =>
        (goal.value +
          (winning && (goal.command.type === 'buildCity' || goal.command.type === 'buildSettlement')
            ? 30
            : 0)) /
        (2 + waitCost(state, playerId, hand, goal.cost, production));
      return score(b) - score(a);
    })[0] ?? null
  );
}
