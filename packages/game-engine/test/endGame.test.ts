import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  calculateVictoryPoints,
  canPlaceSettlement,
  createGame,
  replayCommands,
  stateHash,
  updateLongestRoad,
  vertexHasAdjacentBuilding,
  type GameState,
} from '../src';

function path(state: GameState, length: number, excluded = new Set<string>()): { vertices: string[]; edges: string[] } {
  function walk(vertices: string[], edges: string[]): ReturnType<typeof path> | null {
    if (edges.length === length) return { vertices, edges };
    const last = vertices.at(-1)!;
    for (const edgeId of state.board.vertices[last]!.edges) {
      const edge = state.board.edges[edgeId]!;
      const next = edge.v1 === last ? edge.v2 : edge.v1;
      if (vertices.includes(next) || excluded.has(next)) continue;
      const result = walk([...vertices, next], [...edges, edgeId]);
      if (result) return result;
    }
    return null;
  }
  for (const vertex of Object.keys(state.board.vertices)) {
    if (excluded.has(vertex)) continue;
    const result = walk([vertex], []);
    if (result) return result;
  }
  throw new Error('No suitable path');
}

function awardTransferGame(victoryPoints: number): { state: GameState; cut: string } {
  const state = createGame({
    gameId: 'award-win', seed: 'award-win', config: { victoryPoints },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 20;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  const holderPath = path(state, 6);
  const cutIndex = holderPath.vertices.findIndex((id, index) =>
    index >= 2 && index <= 4 && state.board.vertices[id]!.edges.length === 3);
  if (cutIndex < 0) throw new Error('No branching cut');
  const cut = holderPath.vertices[cutIndex]!;
  const approach = state.board.vertices[cut]!.edges.find((id) => !holderPath.edges.includes(id))!;
  const approachEdge = state.board.edges[approach]!;
  const approachVertex = approachEdge.v1 === cut ? approachEdge.v2 : approachEdge.v1;
  const contenderPath = path(state, 5, new Set([...holderPath.vertices, approachVertex]));
  for (const edge of holderPath.edges) state.board.roads[edge] = 'p2';
  for (const edge of contenderPath.edges) state.board.roads[edge] = 'p1';
  state.board.roads[approach] = 'p0';
  const excluded = new Set(holderPath.vertices);
  for (const id of state.board.vertices[cut]!.edges) {
    const edge = state.board.edges[id]!;
    excluded.add(edge.v1).add(edge.v2);
  }
  for (const kind of ['city', 'city', 'city', 'settlement', 'settlement'] as const) {
    const vertex = Object.keys(state.board.vertices).find((id) =>
      !excluded.has(id) && !state.board.buildings[id] && !vertexHasAdjacentBuilding(state.board, id));
    if (!vertex) throw new Error('No spaced point building');
    state.board.buildings[vertex] = { playerId: 'p1', kind };
  }
  for (const resource of ['wood', 'brick', 'sheep', 'wheat'] as const) {
    state.players[0]!.resources[resource] = 1;
    state.bank[resource] -= 1;
  }
  updateLongestRoad(state);
  expect(state.awards.longestRoad).toBe('p2');
  expect(calculateVictoryPoints(state, 'p1')).toBe(8);
  expect(canPlaceSettlement(state, 'p0', cut, { setup: false })).toBe(true);
  return { state, cut };
}

describe('victory after an off-turn award transfer', () => {
  it.each([10, 11])('checks a transferred award against the %i-point target when the next turn starts', (victoryPoints) => {
    const { state, cut } = awardTransferGame(victoryPoints);
    const build = { type: 'buildSettlement', vertexId: cut } as const;
    const cutResult = applyCommand(state, 'p0', build);
    if (!cutResult.ok) throw new Error(cutResult.error.message);
    expect(cutResult.state.awards.longestRoad).toBe('p1');
    expect(calculateVictoryPoints(cutResult.state, 'p1')).toBe(10);
    expect(cutResult.state.winnerId).toBeNull();
    const endTurn = { type: 'endTurn' } as const;
    const next = applyCommand(cutResult.state, 'p0', endTurn);
    if (!next.ok) throw new Error(next.error.message);
    expect(next.state.phase).toEqual(victoryPoints === 10
      ? { kind: 'gameOver', winnerId: 'p1' }
      : { kind: 'turn', playerId: 'p1', hasRolled: false, devCardPlayed: false, freeRoads: 0 });
    if (victoryPoints === 10) {
      expect(next.events.map((event) => event.type)).toEqual(['turnEnded', 'turnStarted', 'gameWon']);
      expect(applyCommand(next.state, 'p1', { type: 'rollDice' })).toMatchObject({ ok: false, error: { code: 'GAME_OVER' } });
    }
    const replay = replayCommands(state, [
      { commandId: 'cut', playerId: 'p0', command: build },
      { commandId: 'end', playerId: 'p0', command: endTurn },
    ]);
    expect(replay.error).toBeNull();
    expect(stateHash(replay.state)).toBe(stateHash(next.state));
  });
});
