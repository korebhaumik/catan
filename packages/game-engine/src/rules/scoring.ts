import type { BoardState, EdgeId, GameState, PlayerId, VertexId } from '../model/types';

export function calculatePublicVictoryPoints(state: GameState, playerId: PlayerId): number {
  let points = 0;
  for (const building of Object.values(state.board.buildings)) {
    if (building.playerId !== playerId) continue;
    points += building.kind === 'city' ? 2 : 1;
  }
  if (state.awards.longestRoad === playerId) points += 2;
  if (state.awards.largestArmy === playerId) points += 2;
  return points;
}

export function calculateVictoryPoints(state: GameState, playerId: PlayerId): number {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return 0;
  const hiddenVictoryPoints = player.devCards.filter((card) => card.type === 'victoryPoint').length;
  return calculatePublicVictoryPoints(state, playerId) + hiddenVictoryPoints;
}

export function longestRoadLength(state: GameState, playerId: PlayerId): number {
  const board = state.board;
  const playerEdges = Object.entries(board.roads)
    .filter(([, owner]) => owner === playerId)
    .map(([edgeId]) => edgeId);

  if (playerEdges.length === 0) return 0;

  const adjacency = new Map<VertexId, EdgeId[]>();
  for (const edgeId of playerEdges) {
    const edge = board.edges[edgeId];
    if (!edge) continue;
    for (const vertexId of [edge.v1, edge.v2]) {
      const edges = adjacency.get(vertexId) ?? [];
      edges.push(edgeId);
      adjacency.set(vertexId, edges);
    }
  }

  const blocked = (vertexId: VertexId): boolean => {
    const building = board.buildings[vertexId];
    return Boolean(building && building.playerId !== playerId);
  };

  const used = new Set<EdgeId>();
  let best = 0;

  const walk = (vertexId: VertexId, length: number): void => {
    if (length > best) best = length;
    if (blocked(vertexId)) return;
    for (const edgeId of adjacency.get(vertexId) ?? []) {
      if (used.has(edgeId)) continue;
      const edge = board.edges[edgeId];
      if (!edge) continue;
      const next = edge.v1 === vertexId ? edge.v2 : edge.v1;
      used.add(edgeId);
      walk(next, length + 1);
      used.delete(edgeId);
    }
  };

  for (const edgeId of playerEdges) {
    const edge = board.edges[edgeId];
    if (!edge) continue;
    used.add(edgeId);
    walk(edge.v1, 1);
    used.delete(edgeId);
    used.add(edgeId);
    walk(edge.v2, 1);
    used.delete(edgeId);
  }

  return best;
}

function awardForTie(
  current: PlayerId | null,
  lengths: Map<PlayerId, number>,
  minimum: number,
): PlayerId | null {
  const max = Math.max(0, ...lengths.values());
  if (max < minimum) return null;

  const leaders = [...lengths.entries()]
    .filter(([, length]) => length === max)
    .map(([playerId]) => playerId);

  if (current && lengths.get(current) === max) return current;
  if (leaders.length === 1) return leaders[0] ?? null;
  return null;
}

export function updateLongestRoad(state: GameState): boolean {
  const lengths = new Map<PlayerId, number>();
  for (const player of state.players) lengths.set(player.id, longestRoadLength(state, player.id));
  const next = awardForTie(state.awards.longestRoad, lengths, 5);
  if (next === state.awards.longestRoad) return false;
  state.awards.longestRoad = next;
  return true;
}

export function updateLargestArmy(state: GameState): boolean {
  const armies = new Map<PlayerId, number>();
  for (const player of state.players) armies.set(player.id, player.knightsPlayed);
  const next = awardForTie(state.awards.largestArmy, armies, 3);
  if (next === state.awards.largestArmy) return false;
  state.awards.largestArmy = next;
  return true;
}

export function hasWon(state: GameState, playerId: PlayerId): boolean {
  return calculateVictoryPoints(state, playerId) >= state.config.victoryPoints;
}

export function countRoadsForPlayer(board: BoardState, playerId: PlayerId): number {
  return Object.values(board.roads).filter((owner) => owner === playerId).length;
}
