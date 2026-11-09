import type {
  BoardState,
  EdgeId,
  GameState,
  PlayerId,
  Resource,
  VertexId,
} from '../model/types';
import { canAfford, emptyResources } from '../model/resources';

export const COSTS = {
  road: { wood: 1, brick: 1, sheep: 0, wheat: 0, ore: 0 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 0 },
  city: { wood: 0, brick: 0, sheep: 0, wheat: 2, ore: 3 },
  devCard: { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 },
} as const;

export const PIECE_LIMITS = {
  roads: 15,
  settlements: 5,
  cities: 4,
} as const;

export function countPlayerRoads(board: BoardState, playerId: PlayerId): number {
  return Object.values(board.roads).filter((owner) => owner === playerId).length;
}

export function countPlayerBuildings(board: BoardState, playerId: PlayerId): number {
  return Object.values(board.buildings).filter((building) => building.playerId === playerId).length;
}

export function countPlayerSettlements(board: BoardState, playerId: PlayerId): number {
  return Object.values(board.buildings).filter(
    (building) => building.playerId === playerId && building.kind === 'settlement',
  ).length;
}

export function countPlayerCities(board: BoardState, playerId: PlayerId): number {
  return Object.values(board.buildings).filter(
    (building) => building.playerId === playerId && building.kind === 'city',
  ).length;
}

export function vertexHasAdjacentBuilding(board: BoardState, vertexId: VertexId): boolean {
  const vertex = board.vertices[vertexId];
  if (!vertex) return true;
  return vertex.edges.some((edgeId) => {
    const edge = board.edges[edgeId];
    if (!edge) return false;
    const otherId = edge.v1 === vertexId ? edge.v2 : edge.v1;
    return Boolean(board.buildings[otherId]);
  });
}

export function playerHasRoadOnVertex(board: BoardState, playerId: PlayerId, vertexId: VertexId): boolean {
  const vertex = board.vertices[vertexId];
  if (!vertex) return false;
  return vertex.edges.some((edgeId) => board.roads[edgeId] === playerId);
}

export function vertexConnectsToPlayer(board: BoardState, playerId: PlayerId, vertexId: VertexId): boolean {
  const vertex = board.vertices[vertexId];
  if (!vertex) return false;
  if (board.buildings[vertexId]?.playerId === playerId) return true;
  return playerHasRoadOnVertex(board, playerId, vertexId);
}

export function edgeConnectsToPlayer(board: BoardState, playerId: PlayerId, edgeId: EdgeId): boolean {
  const edge = board.edges[edgeId];
  if (!edge) return false;
  return vertexConnectsToPlayer(board, playerId, edge.v1) || vertexConnectsToPlayer(board, playerId, edge.v2);
}

export function canPlaceSettlement(
  state: GameState,
  playerId: PlayerId,
  vertexId: VertexId,
  options: { setup: boolean },
): boolean {
  const board = state.board;
  const vertex = board.vertices[vertexId];
  if (!vertex) return false;
  if (board.buildings[vertexId]) return false;
  if (vertexHasAdjacentBuilding(board, vertexId)) return false;
  if (countPlayerBuildings(board, playerId) >= PIECE_LIMITS.settlements) return false;
  if (!options.setup && !playerHasRoadOnVertex(board, playerId, vertexId)) return false;
  return true;
}

export function canPlaceRoad(
  state: GameState,
  playerId: PlayerId,
  edgeId: EdgeId,
  options: { setup: boolean; setupVertex?: VertexId | null },
): boolean {
  const board = state.board;
  const edge = board.edges[edgeId];
  if (!edge) return false;
  if (board.roads[edgeId]) return false;
  if (countPlayerRoads(board, playerId) >= PIECE_LIMITS.roads) return false;
  if (options.setup) {
    const setupVertex = options.setupVertex ?? null;
    if (!setupVertex) return false;
    return edge.v1 === setupVertex || edge.v2 === setupVertex;
  }
  return edgeConnectsToPlayer(board, playerId, edgeId);
}

export function canUpgradeToCity(state: GameState, playerId: PlayerId, vertexId: VertexId): boolean {
  const building = state.board.buildings[vertexId];
  if (!building) return false;
  if (building.playerId !== playerId || building.kind !== 'settlement') return false;
  return countPlayerCities(state.board, playerId) < PIECE_LIMITS.cities;
}

export function getSettlementCandidates(
  state: GameState,
  playerId: PlayerId,
  options: { setup: boolean },
): VertexId[] {
  return Object.keys(state.board.vertices).filter((vertexId) =>
    canPlaceSettlement(state, playerId, vertexId, options),
  );
}

export function getRoadCandidates(
  state: GameState,
  playerId: PlayerId,
  options: { setup: boolean; setupVertex?: VertexId | null },
): EdgeId[] {
  return Object.keys(state.board.edges).filter((edgeId) =>
    canPlaceRoad(state, playerId, edgeId, options),
  );
}

export function getCityCandidates(state: GameState, playerId: PlayerId): VertexId[] {
  return Object.keys(state.board.buildings).filter((vertexId) =>
    canUpgradeToCity(state, playerId, vertexId),
  );
}

export function canPayFor(state: GameState, playerId: PlayerId, cost: Partial<Record<Resource, number>>): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return false;
  return canAfford(player.resources, { ...emptyResources(), ...cost });
}

export function portRatiosForPlayer(state: GameState, playerId: PlayerId): number[] {
  const ratios: number[] = [];
  for (const port of Object.values(state.board.ports)) {
    const ownsPort = port.vertices.some(
      (vertexId) => state.board.buildings[vertexId]?.playerId === playerId,
    );
    if (ownsPort) ratios.push(port.ratio);
  }
  return ratios;
}

export function bestBankRatio(
  state: GameState,
  playerId: PlayerId,
  resource: Resource,
): 2 | 3 | 4 {
  let ratio: 2 | 3 | 4 = 4;
  for (const port of Object.values(state.board.ports)) {
    const ownsPort = port.vertices.some(
      (vertexId) => state.board.buildings[vertexId]?.playerId === playerId,
    );
    if (!ownsPort) continue;
    if (port.ratio === 2 && port.resource === resource) return 2;
    if (port.ratio === 3) ratio = 3;
  }
  return ratio;
}
