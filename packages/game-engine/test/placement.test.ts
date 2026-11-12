import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  canPlaceSettlement,
  countPlayerCities,
  countPlayerSettlements,
  createGame,
  emptyResources,
  getLegalHints,
  RESOURCES,
  toView,
  vertexHasAdjacentBuilding,
  type Building,
  type GameState,
  type ResourceMap,
} from '../src';

function makeGame(): GameState {
  const state = createGame({
    gameId: 'placement-regression', seed: 'placement-regression', config: { victoryPoints: 20 },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  return state;
}

function fund(state: GameState, resources: ResourceMap): void {
  state.players[0]!.resources = resources;
  for (const resource of RESOURCES) state.bank[resource] -= resources[resource];
}

function vacantSite(state: GameState): string {
  const vertex = Object.values(state.board.vertices).find((candidate) =>
    !state.board.buildings[candidate.id] && !vertexHasAdjacentBuilding(state.board, candidate.id),
  );
  if (!vertex) throw new Error('No spaced building site');
  return vertex.id;
}

function placeBuildings(state: GameState, kinds: Building['kind'][]): string[] {
  return kinds.map((kind) => {
    const vertexId = vacantSite(state);
    state.board.buildings[vertexId] = { playerId: 'p0', kind };
    return vertexId;
  });
}

describe('independent settlement and city supplies', () => {
  it('returns the settlement piece on a city upgrade and allows it to be built again', () => {
    const state = makeGame();
    const [upgrade] = placeBuildings(state, Array<Building['kind']>(5).fill('settlement'));
    const target = vacantSite(state);
    state.board.roads[state.board.vertices[target]!.edges[0]!] = 'p0';
    fund(state, { wood: 1, brick: 1, sheep: 1, wheat: 3, ore: 3 });
    expect(toView(state, 'p0').players[0]!.settlementsLeft).toBe(0);

    const upgraded = applyCommand(state, 'p0', { type: 'buildCity', vertexId: upgrade! });
    if (!upgraded.ok) throw new Error(upgraded.error.message);
    expect(toView(upgraded.state, 'p0').players[0]!).toMatchObject({ settlementsLeft: 1, citiesLeft: 3 });
    expect(getLegalHints(upgraded.state, 'p0').build.settlements).toContain(target);
    const rebuilt = applyCommand(upgraded.state, 'p0', { type: 'buildSettlement', vertexId: target });
    if (!rebuilt.ok) throw new Error(rebuilt.error.message);
    expect(countPlayerSettlements(rebuilt.state.board, 'p0')).toBe(5);
    expect(countPlayerCities(rebuilt.state.board, 'p0')).toBe(1);
    expect(rebuilt.state.players[0]!.resources).toEqual(emptyResources());
    expect(Object.values(rebuilt.state.bank)).toEqual([19, 19, 19, 19, 19]);
  });

  it('supports all five settlements alongside four cities without rejecting the next turn', () => {
    const state = makeGame();
    placeBuildings(state, ['city', 'city', 'city', 'city', 'settlement', 'settlement', 'settlement', 'settlement']);
    const target = vacantSite(state);
    state.board.roads[state.board.vertices[target]!.edges[0]!] = 'p0';
    fund(state, { ...emptyResources(), wood: 1, brick: 1, sheep: 1, wheat: 1 });
    expect(canPlaceSettlement(state, 'p0', target, { setup: false })).toBe(true);
    const built = applyCommand(state, 'p0', { type: 'buildSettlement', vertexId: target });
    if (!built.ok) throw new Error(built.error.message);
    expect(toView(built.state, 'p0').players[0]!).toMatchObject({ settlementsLeft: 0, citiesLeft: 0 });
    expect(canPlaceSettlement(built.state, 'p0', vacantSite(built.state), { setup: true })).toBe(false);
    expect(applyCommand(built.state, 'p0', { type: 'endTurn' }).ok).toBe(true);
  });

  it.each([
    { kind: 'settlement' as const, count: 6 },
    { kind: 'city' as const, count: 5 },
  ])('still rejects $count $kind pieces', ({ kind, count }) => {
    const state = makeGame();
    placeBuildings(state, Array<Building['kind']>(count).fill(kind));
    expect(applyCommand(state, 'p0', { type: 'endTurn' })).toMatchObject({ ok: false, error: { code: 'INVARIANT' } });
  });
});
