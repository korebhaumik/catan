import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  chooseBotCommand,
  chooseBotDiscard,
  createGame,
  bankSupply,
  emptyResources,
  PORTRAIT_COLORS,
  resourceTotal,
  type GameState,
  type ResourceMap,
} from '../src';

function game(count = 4): GameState {
  return createGame({
    seed: 'bot-scenarios',
    players: PORTRAIT_COLORS.slice(0, count).map((color, index) => ({
      id: `p${index}`,
      name: color,
      color,
      isBot: true,
    })),
  });
}
function turn(state: GameState, hand: Partial<ResourceMap> = {}): void {
  state.turnNumber = 10;
  state.turn = {
    playerId: 'p0',
    hasRolled: true,
    devCardPlayed: false,
    freeRoads: 0,
  };
  state.phase = { kind: 'turn', ...state.turn };
  state.players[0]!.resources = { ...emptyResources(), ...hand };
}
// Two expansion routes from A: C has excellent wheat/ore; Y is a poor sheep coast.
function network(): GameState {
  const state = game();
  state.board = {
    hexes: {
      food: { id: 'food', q: 0, r: 0, x: 0, y: 0, terrain: 'field', token: 6 },
      metal: {
        id: 'metal',
        q: 1,
        r: 0,
        x: 0,
        y: 0,
        terrain: 'mountain',
        token: 8,
      },
      wool: {
        id: 'wool',
        q: 2,
        r: 0,
        x: 0,
        y: 0,
        terrain: 'pasture',
        token: 2,
      },
      desert: {
        id: 'desert',
        q: 3,
        r: 0,
        x: 0,
        y: 0,
        terrain: 'desert',
        token: null,
      },
    },
    vertices: {},
    edges: {},
    buildings: {},
    roads: {},
    ports: {},
    robberHex: 'desert',
  };
  for (const id of ['A', 'B', 'C', 'X', 'Y', 'Z'])
    state.board.vertices[id] = {
      id,
      x: 0,
      y: 0,
      edges: [],
      hexes: id === 'A' || id === 'C' ? ['food', 'metal'] : ['wool'],
    };
  for (const [id, v1, v2] of [
    ['AB', 'A', 'B'],
    ['BC', 'B', 'C'],
    ['AX', 'A', 'X'],
    ['XY', 'X', 'Y'],
    ['YZ', 'Y', 'Z'],
  ]) {
    state.board.edges[id!] = { id: id!, v1: v1!, v2: v2!, hexes: [] };
    state.board.vertices[v1!]!.edges.push(id!);
    state.board.vertices[v2!]!.edges.push(id!);
  }
  return state;
}
function balanced(state: GameState): GameState {
  const copy = structuredClone(state);
  for (const resource of ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const) {
    copy.bank[resource] =
      bankSupply(copy.players.length) -
      copy.players.reduce((sum, p) => sum + p.resources[resource], 0);
  }
  return copy;
}
function legal(state: GameState) {
  const command = chooseBotCommand(state, 'p0');
  expect(command).not.toBeNull();
  const result = applyCommand(balanced(state), 'p0', command!);
  if (!result.ok) throw new Error(result.error.message);
  return command;
}

describe('competitive bot scenarios', () => {
  it('selects high expected production for the first settlement', () => {
    const state = network();
    const command = legal(state);
    expect(command?.type).toBe('placeSetupSettlement');
    if (command?.type === 'placeSetupSettlement') expect(['A', 'C']).toContain(command.vertexId);
  });

  it('adds missing resource coverage rather than duplicating an equally productive site', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    state.board.hexes.wool!.token = 6;
    state.board.vertices.Y!.hexes = ['wool'];
    state.phase = {
      kind: 'setup',
      round: 2,
      seatIndex: 0,
      step: 'settlement',
      lastSettlement: null,
    };
    // C duplicates wheat/ore; Y gains wood, brick and sheep at equal total pips.
    state.board.hexes.wood = {
      ...state.board.hexes.wool!,
      id: 'wood',
      terrain: 'forest',
      token: 8,
    };
    state.board.hexes.brick = {
      ...state.board.hexes.wool!,
      id: 'brick',
      terrain: 'hill',
      token: 2,
    };
    state.board.vertices.Y!.hexes = ['wool', 'wood', 'brick'];
    expect(legal(state)).toEqual({
      type: 'placeSetupSettlement',
      vertexId: 'Y',
    });
  });

  it('points setup roads and paid expansion roads toward a viable productive settlement', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    state.phase = {
      kind: 'setup',
      round: 1,
      seatIndex: 0,
      step: 'road',
      lastSettlement: 'A',
    };
    expect(legal(state)).toEqual({ type: 'placeSetupRoad', edgeId: 'AB' });
    turn(state, { wood: 3, brick: 3, sheep: 1, wheat: 1 });
    expect(legal(state)).toEqual({ type: 'buildRoad', edgeId: 'AB' });
  });

  it('uses a Road Building card before spending on its planned expansion', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wood: 3, brick: 3, sheep: 1, wheat: 1 });
    state.players[0]!.devCards = [{ id: 'roads', type: 'roadBuilding', boughtOnTurn: 1 }];
    expect(legal(state)).toEqual({ type: 'playRoadBuilding' });
  });

  it('completes a three-player game with deterministic default decisions', () => {
    let state = game(3);
    for (let step = 0; step < 5000 && state.phase.kind !== 'gameOver'; step += 1) {
      const phase = state.phase;
      const actor =
        phase.kind === 'setup'
          ? state.players[phase.seatIndex]!.id
          : phase.kind === 'discard'
            ? Object.keys(phase.pending)[0]!
            : phase.playerId;
      const command = chooseBotCommand(state, actor);
      expect(command).toEqual(chooseBotCommand(structuredClone(state), actor));
      if (!command) throw new Error('Missing command');
      const result = applyCommand(state, actor, command);
      if (!result.ok) throw new Error(result.error.message);
      state = result.state;
    }
    expect(state.phase.kind).toBe('gameOver');
  });

  it('upgrades the more productive settlement and saves toward a city instead of buying a card', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    state.board.buildings.Y = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wheat: 2, ore: 3, sheep: 1 });
    expect(legal(state)).toEqual({ type: 'buildCity', vertexId: 'A' });
    state.players[0]!.resources.ore = 2;
    expect(legal(state)).toEqual({ type: 'endTurn' });
  });

  it.each([false, true])(
    'takes a winning settlement using its own hidden points (playable knight: %s)',
    (withKnight) => {
      const state = network();
      state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
      for (const id of ['D', 'E', 'F']) {
        state.board.vertices[id] = {
          id,
          x: 0,
          y: 0,
          edges: [],
          hexes: ['food', 'metal'],
        };
        state.board.buildings[id] = { playerId: 'p0', kind: 'city' };
      }
      state.board.roads.YZ = 'p0';
      turn(state, { wood: 1, brick: 1, sheep: 1, wheat: 1, ore: 1 });
      state.players[0]!.devCards = [
        { id: 'vp1', type: 'victoryPoint', boughtOnTurn: 1 },
        { id: 'vp2', type: 'victoryPoint', boughtOnTurn: 1 },
      ];
      if (withKnight)
        state.players[0]!.devCards.push({ id: 'knight', type: 'knight', boughtOnTurn: 1 });

      // Seven public points plus two private points: Y wins now; a city needs saving.
      const command = legal(state);
      expect(command).toEqual({ type: 'buildSettlement', vertexId: 'Y' });
      const result = applyCommand(balanced(state), 'p0', command!);
      expect(result.ok && result.state.winnerId).toBe('p0');
    },
  );

  it('exchanges surplus through a port to complete a city and stops trading once ready', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    state.board.ports.port = {
      id: 'port',
      edgeId: 'AB',
      vertices: ['A', 'B'],
      ratio: 2,
      resource: 'wood',
      x: 0,
      y: 0,
    };
    turn(state, { wood: 2, wheat: 2, ore: 2 });
    const command = legal(state);
    expect(command).toEqual({
      type: 'maritimeTrade',
      give: 'wood',
      receive: 'ore',
    });
    const result = applyCommand(balanced(state), 'p0', command!);
    if (!result.ok) throw new Error(result.error.message);
    expect(legal(result.state)).toEqual({ type: 'buildCity', vertexId: 'A' });
  });

  it('protects city resources during discard', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wood: 5, wheat: 2, ore: 3 });
    state.phase = { kind: 'discard', pending: { p0: 5 } };
    expect(chooseBotDiscard(state, 'p0')).toEqual({
      wood: 5,
      brick: 0,
      sheep: 0,
      wheat: 0,
      ore: 0,
    });
    legal(state);
  });

  it('blocks a threatening opponent without blocking its own production', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'city' };
    state.board.buildings.Y = { playerId: 'p1', kind: 'city' };
    state.board.hexes.wool!.token = 6;
    state.players[1]!.resources.wood = 2;
    state.phase = { kind: 'robber', playerId: 'p0', reason: 'seven' };
    expect(legal(state)).toEqual({ type: 'moveRobber', hexId: 'wool' });
    expect(chooseBotCommand(state, 'p2')).toBeNull();
  });

  it('accepts a fair trade that completes its plan and declines a distracting one', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wood: 1, wheat: 2, ore: 2 });
    const trade = {
      id: 'offer',
      proposer: 'p1',
      responses: {},
      offer: { ...emptyResources(), ore: 1 },
      request: { ...emptyResources(), wood: 1 },
    };
    state.trades = [trade];
    state.players[1]!.resources.ore = 1;
    expect(legal(state)).toEqual({
      type: 'respondTrade',
      offerId: 'offer',
      accept: true,
    });
    trade.offer = { ...emptyResources(), sheep: 1 };
    state.players[1]!.resources.sheep = 1;
    expect(legal(state)).toEqual({
      type: 'respondTrade',
      offerId: 'offer',
      accept: false,
    });
  });

  it('uses Year of Plenty to complete its goal and a knight to unblock its production', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wheat: 2, ore: 1 });
    state.players[0]!.devCards = [{ id: 'plenty', type: 'yearOfPlenty', boughtOnTurn: 1 }];
    expect(legal(state)).toEqual({
      type: 'playYearOfPlenty',
      resources: ['ore', 'ore'],
    });
    state.players[0]!.devCards = [{ id: 'knight', type: 'knight', boughtOnTurn: 1 }];
    state.board.robberHex = 'food';
    state.awards.largestArmy = 'p0';
    state.turn.hasRolled = false;
    state.phase = { kind: 'turn', ...state.turn };
    expect(legal(state)).toEqual({ type: 'playKnight' });
  });

  it('uses an available Year of Plenty pair when the preferred pair exceeds bank stock', () => {
    const state = network();
    state.board.buildings.A = { playerId: 'p0', kind: 'settlement' };
    turn(state, { wheat: 2, ore: 1 });
    state.players[0]!.devCards = [{ id: 'plenty', type: 'yearOfPlenty', boughtOnTurn: 1 }];
    state.players[1]!.resources.ore = 17;
    const scarce = balanced(state);
    expect(scarce.bank.ore).toBe(1);

    const command = legal(scarce);
    expect(command?.type).toBe('playYearOfPlenty');
    if (command?.type !== 'playYearOfPlenty') throw new Error('Expected Year of Plenty');
    expect(command.resources.filter((r) => r === 'ore')).toHaveLength(1);
    const result = applyCommand(scarce, 'p0', command);
    expect(result.ok && result.state.players[0]!.resources.ore).toBe(2);
    expect(result.ok && result.state.bank.ore).toBe(0);
  });

  it.each([3, 4, 5, 6])('is deterministic and ignores hidden information at %i seats', (count) => {
    const state = game(count);
    turn(state, { sheep: 1 });
    state.players[0]!.devCards = [{ id: 'mono', type: 'monopoly', boughtOnTurn: 1 }];
    for (const p of state.players.slice(1))
      p.resources = { wood: count === 3 ? 6 : 4, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    for (const p of state.players.slice(1))
      p.devCards = [{ id: 'secret', type: 'knight', boughtOnTurn: 0 }];
    const before = structuredClone(state);
    const first = chooseBotCommand(state, 'p0');
    expect(first?.type).toBe('playMonopoly');
    expect(chooseBotCommand(state, 'p0')).toEqual(first);
    expect(state).toEqual(before);
    for (const p of state.players.slice(1)) {
      p.resources = { ...emptyResources(), ore: resourceTotal(p.resources) };
      p.devCards = [{ id: 'secret', type: 'victoryPoint', boughtOnTurn: 0 }];
    }
    state.devDeck.reverse();
    state.rng.value += 100;
    expect(chooseBotCommand(state, 'p0')).toEqual(first);
    expect(applyCommand(balanced(state), 'p0', first!).ok).toBe(true);
  });
});
