import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  calculatePublicVictoryPoints,
  calculateVictoryPoints,
  canPlaceRoad,
  canPlaceSettlement,
  canUpgradeToCity,
  createGame,
  emptyResources,
  getLegalHints,
  longestRoadLength,
  produceResources,
  RESOURCES,
  toView,
  type GameCommand,
  type GameState,
  type ResourceMap,
} from '../src';

function makeGame(): GameState {
  return createGame({
    gameId: 'rule-characterization',
    seed: 'rule-characterization',
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
}

function setTurn(state: GameState): void {
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
}

function fund(state: GameState, resources: ResourceMap): void {
  state.players[0]!.resources = { ...resources };
  for (const resource of RESOURCES) state.bank[resource] -= resources[resource];
}

describe('production characterization', () => {
  function producingGame(): GameState {
    const state = makeGame();
    for (const hex of Object.values(state.board.hexes)) hex.token = null;
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.terrain !== 'desert')!;
    hex.terrain = 'forest';
    hex.token = 6;
    const vertices = Object.values(state.board.vertices).filter((vertex) => vertex.hexes.includes(hex.id));
    state.board.buildings[vertices[0]!.id] = { playerId: 'p0', kind: 'settlement' };
    state.board.buildings[vertices[2]!.id] = { playerId: 'p1', kind: 'city' };
    return state;
  }

  it('pays one per settlement and two per city only on the rolled number', () => {
    const state = producingGame();
    expect(produceResources(state, 5).production.p0).toEqual(emptyResources());
    const result = produceResources(state, 6);
    expect(result.production).toEqual({
      p0: { ...emptyResources(), wood: 1 },
      p1: { ...emptyResources(), wood: 2 },
      p2: emptyResources(),
    });
    expect(state.bank.wood).toBe(16);
    expect(state.players.map((player) => player.resources.wood)).toEqual([1, 2, 0]);
  });

  it('blocks all demand for a scarce resource while paying other resources', () => {
    const state = producingGame();
    state.players[2]!.resources.wood = 17;
    state.bank.wood = 2;
    const other = Object.values(state.board.hexes).find((hex) => hex.token === null && hex.terrain !== 'desert')!;
    other.terrain = 'mountain';
    other.token = 6;
    const vertex = Object.values(state.board.vertices).find((candidate) =>
      candidate.hexes.includes(other.id) && !state.board.buildings[candidate.id])!;
    state.board.buildings[vertex.id] = { playerId: 'p2', kind: 'settlement' };
    const result = produceResources(state, 6);
    expect(result.blockedResources).toEqual(['wood']);
    expect(state.players.map((player) => player.resources.wood)).toEqual([0, 0, 17]);
    expect(state.players[2]!.resources.ore).toBe(1);
    expect(state.bank).toMatchObject({ wood: 2, ore: 18 });
  });

  it('blocks the robber hex and ignores bank counts when scarcity is disabled', () => {
    const state = producingGame();
    const hex = Object.values(state.board.hexes).find((candidate) => candidate.token === 6)!;
    state.board.robberHex = hex.id;
    expect(produceResources(state, 6).production.p1!.wood).toBe(0);
    state.board.robberHex = Object.values(state.board.hexes).find((candidate) => candidate.terrain === 'desert')!.id;
    state.config.bankScarcity = false;
    state.bank.wood = 0;
    expect(produceResources(state, 6).production.p1!.wood).toBe(2);
    expect(state.bank.wood).toBe(0);
  });
});

describe('build payment and placement characterization', () => {
  const builds = [
    { type: 'buildRoad', cost: { ...emptyResources(), wood: 1, brick: 1 } },
    { type: 'buildSettlement', cost: { ...emptyResources(), wood: 1, brick: 1, sheep: 1, wheat: 1 } },
    { type: 'buildCity', cost: { ...emptyResources(), wheat: 2, ore: 3 } },
    { type: 'buyDevCard', cost: { ...emptyResources(), sheep: 1, wheat: 1, ore: 1 } },
  ] as const;

  function buildScenario(type: (typeof builds)[number]['type']): { state: GameState; command: GameCommand } {
    const state = makeGame();
    setTurn(state);
    const edge = Object.values(state.board.edges)[0]!;
    if (type === 'buildRoad' || type === 'buildCity') {
      state.board.buildings[edge.v1] = { playerId: 'p0', kind: 'settlement' };
    }
    if (type === 'buildSettlement') state.board.roads[edge.id] = 'p0';
    const command: GameCommand = type === 'buildRoad' ? { type, edgeId: edge.id }
      : type === 'buildSettlement' || type === 'buildCity' ? { type, vertexId: edge.v1 } : { type };
    return { state, command };
  }

  it.each(builds)('charges the exact cost of $type and leaves the input unchanged', ({ type, cost }) => {
    const { state, command } = buildScenario(type);
    fund(state, cost);
    const before = structuredClone(state);
    const result = applyCommand(state, 'p0', command);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error.message);
    expect(state).toEqual(before);
    expect(result.state.players[0]!.resources).toEqual(emptyResources());
    expect(Object.values(result.state.bank)).toEqual([19, 19, 19, 19, 19]);
    expect(result.events.map((event) => event.type)).toContain({
      buildRoad: 'roadBuilt', buildSettlement: 'settlementBuilt', buildCity: 'cityBuilt', buyDevCard: 'devCardBought',
    }[type]);
  });

  it.each(builds)('rejects $type atomically when one required resource is missing', ({ type, cost }) => {
    const { state, command } = buildScenario(type);
    const resources = { ...cost };
    const missing = RESOURCES.find((resource) => resources[resource] > 0)!;
    resources[missing] -= 1;
    fund(state, resources);
    const before = structuredClone(state);
    expect(applyCommand(state, 'p0', command)).toMatchObject({ ok: false, error: { code: 'INSUFFICIENT_RESOURCES' } });
    expect(state).toEqual(before);
  });

  it('requires road connectivity outside setup and preserves the distance rule in setup', () => {
    const state = makeGame();
    const edge = Object.values(state.board.edges)[0]!;
    expect(canPlaceSettlement(state, 'p0', edge.v1, { setup: false })).toBe(false);
    expect(canPlaceSettlement(state, 'p0', edge.v1, { setup: true })).toBe(true);
    state.board.roads[edge.id] = 'p0';
    expect(canPlaceSettlement(state, 'p0', edge.v1, { setup: false })).toBe(true);
    state.board.buildings[edge.v2] = { playerId: 'p1', kind: 'settlement' };
    expect(canPlaceSettlement(state, 'p0', edge.v1, { setup: true })).toBe(false);
    expect(canPlaceSettlement(state, 'p0', 'missing', { setup: true })).toBe(false);
  });

  it('anchors setup roads to the last settlement and upgrades only owned settlements', () => {
    const state = makeGame();
    const edge = Object.values(state.board.edges)[0]!;
    expect(canPlaceRoad(state, 'p0', edge.id, { setup: true })).toBe(false);
    expect(canPlaceRoad(state, 'p0', edge.id, { setup: true, setupVertex: edge.v1 })).toBe(true);
    state.board.buildings[edge.v1] = { playerId: 'p0', kind: 'settlement' };
    expect(canUpgradeToCity(state, 'p1', edge.v1)).toBe(false);
    expect(canUpgradeToCity(state, 'p0', edge.v1)).toBe(true);
    state.board.buildings[edge.v1]!.kind = 'city';
    expect(canUpgradeToCity(state, 'p0', edge.v1)).toBe(false);
  });
});

describe('robber, road length, and victory point characterization', () => {
  it('rejects invalid robber moves and restores pre-roll knight flags after a move without victims', () => {
    const state = makeGame();
    setTurn(state);
    state.turn.hasRolled = false;
    state.turn.devCardPlayed = true;
    state.phase = { kind: 'robber', playerId: 'p0', reason: 'knight' };
    const before = structuredClone(state);
    for (const hexId of ['missing', state.board.robberHex]) {
      expect(applyCommand(state, 'p0', { type: 'moveRobber', hexId })).toMatchObject({ ok: false, error: { code: 'INVALID_PLACEMENT' } });
    }
    const hexId = getLegalHints(state, 'p0').robberHexes[0]!;
    expect(applyCommand(state, 'p1', { type: 'moveRobber', hexId })).toMatchObject({ ok: false, error: { code: 'NOT_YOUR_TURN' } });
    const result = applyCommand(state, 'p0', { type: 'moveRobber', hexId });
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.phase).toEqual({ kind: 'turn', ...state.turn });
    expect(state).toEqual(before);
  });

  it('counts a hex loop once and excludes the third arm of a branch', () => {
    const state = makeGame();
    const hex = Object.values(state.board.hexes)[0]!;
    const loop = Object.values(state.board.edges).filter((edge) => edge.hexes.includes(hex.id));
    expect(loop).toHaveLength(6);
    for (const edge of loop) state.board.roads[edge.id] = 'p0';
    expect(longestRoadLength(state, 'p0')).toBe(6);
    state.board.roads = {};
    const center = Object.values(state.board.vertices).find((vertex) => vertex.edges.length === 3)!;
    for (const edgeId of center.edges) state.board.roads[edgeId] = 'p0';
    expect(longestRoadLength(state, 'p0')).toBe(2);
    state.board.buildings[center.id] = { playerId: 'p1', kind: 'settlement' };
    expect(longestRoadLength(state, 'p0')).toBe(1);
  });

  it('adds buildings and both awards publicly, keeping victory cards private', () => {
    const state = makeGame();
    const vertices = Object.keys(state.board.vertices);
    state.board.buildings[vertices[0]!] = { playerId: 'p0', kind: 'settlement' };
    state.board.buildings[vertices[2]!] = { playerId: 'p0', kind: 'city' };
    state.awards = { longestRoad: 'p0', largestArmy: 'p0' };
    state.players[0]!.devCards.push({ id: 'victory', type: 'victoryPoint', boughtOnTurn: 0 });
    expect(calculatePublicVictoryPoints(state, 'p0')).toBe(7);
    expect(calculateVictoryPoints(state, 'p0')).toBe(8);
    expect(toView(state, 'p0').me!.totalVictoryPoints).toBe(8);
    expect(toView(state, 'p1').players[0]!.publicVictoryPoints).toBe(7);
    expect(toView(state, null).me).toBeNull();
  });
});
