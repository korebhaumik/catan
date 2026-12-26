import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  bestBankRatio,
  calculateVictoryPoints,
  chooseBotCommand,
  createGame,
  getLegalCommands,
  getRoadCandidates,
  longestRoadLength,
  nextInt,
  updateLongestRoad,
  updateLargestArmy,
  type EdgeId,
  type GameState,
  type PlayerId,
  type Resource,
  type VertexId,
} from '../src';

function makeGame(players = 3, config: Parameters<typeof createGame>[0]['config'] = {}): GameState {
  const colors = ['red', 'blue', 'white', 'orange', 'green', 'purple'] as const;
  return createGame({
    seed: `scenario-${players}`,
    config,
    players: Array.from({ length: players }, (_, index) => ({
      id: `p${index}`,
      name: `Player ${index}`,
      color: colors[index] ?? 'green',
    })),
  });
}

function setTurn(
  state: GameState,
  playerId: PlayerId,
  flags: { hasRolled?: boolean; devCardPlayed?: boolean; freeRoads?: number } = {},
): void {
  const turn = {
    playerId,
    hasRolled: flags.hasRolled ?? true,
    devCardPlayed: flags.devCardPlayed ?? false,
    freeRoads: flags.freeRoads ?? 0,
  };
  state.turn = { ...turn };
  state.phase = { kind: 'turn', ...turn };
}

function give(state: GameState, playerId: PlayerId, resource: Resource, amount: number): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error(`Unknown player ${playerId}`);
  player.resources[resource] += amount;
  state.bank[resource] -= amount;
}

function forceDice(state: GameState, dice: [number, number]): void {
  for (let value = 1; value < 1_000_000; value += 1) {
    const rng = { value };
    const first = nextInt(rng, 6) + 1;
    const second = nextInt(rng, 6) + 1;
    if (first === dice[0] && second === dice[1]) {
      state.rng.value = value;
      return;
    }
  }
  throw new Error(`Could not force dice ${dice.join(',')}`);
}

function findPath(state: GameState, length: number): EdgeId[] {
  const path: EdgeId[] = [];
  const usedVertices = new Set<VertexId>();

  const walk = (vertexId: VertexId, depth: number): boolean => {
    if (depth === length) return true;
    const vertex = state.board.vertices[vertexId];
    if (!vertex) return false;
    for (const edgeId of vertex.edges) {
      if (path.includes(edgeId)) continue;
      const edge = state.board.edges[edgeId];
      if (!edge) continue;
      const next = edge.v1 === vertexId ? edge.v2 : edge.v1;
      if (usedVertices.has(next)) continue;
      path.push(edgeId);
      usedVertices.add(next);
      if (walk(next, depth + 1)) return true;
      usedVertices.delete(next);
      path.pop();
    }
    return false;
  };

  for (const edge of Object.values(state.board.edges)) {
    path.length = 0;
    usedVertices.clear();
    path.push(edge.id);
    usedVertices.add(edge.v1);
    usedVertices.add(edge.v2);
    if (walk(edge.v2, 1)) return [...path];
    path.length = 0;
    usedVertices.clear();
    path.push(edge.id);
    usedVertices.add(edge.v1);
    usedVertices.add(edge.v2);
    if (walk(edge.v1, 1)) return [...path];
  }
  throw new Error('No path found');
}

function pathVertices(state: GameState, path: EdgeId[]): VertexId[] {
  const first = state.board.edges[path[0] ?? ''];
  if (!first) throw new Error('Empty path');
  const vertices: VertexId[] = [first.v1, first.v2];
  for (let index = 1; index < path.length; index += 1) {
    const edge = state.board.edges[path[index] ?? ''];
    if (!edge) throw new Error('Unknown edge in path');
    const last = vertices[vertices.length - 1];
    vertices.push(edge.v1 === last ? edge.v2 : edge.v1);
  }
  return vertices;
}

function findHexAndVertex(state: GameState): { hexId: string; vertexId: VertexId } {
  const hex = Object.values(state.board.hexes).find(
    (candidate) => candidate.id !== state.board.robberHex,
  );
  if (!hex) throw new Error('No alternate hex');
  const vertex = Object.values(state.board.vertices).find((candidate) =>
    candidate.hexes.includes(hex.id),
  );
  if (!vertex) throw new Error('No vertex on hex');
  return { hexId: hex.id, vertexId: vertex.id };
}

function emptyOffer(): { wood: number; brick: number; sheep: number; wheat: number; ore: number } {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

it('trades with the sixth seat while conserving the larger resource supply', () => {
  const state = makeGame(6);
  setTurn(state, 'p0');
  give(state, 'p0', 'wood', 1);
  give(state, 'p5', 'ore', 1);
  const offered = applyCommand(state, 'p0', {
    type: 'offerTrade', offer: { ...emptyOffer(), wood: 1 }, request: { ...emptyOffer(), ore: 1 },
  });
  if (!offered.ok || !offered.state.trades[0]) throw new Error('Trade could not be offered');
  const accepted = applyCommand(offered.state, 'p5', {
    type: 'respondTrade', offerId: offered.state.trades[0].id, accept: true,
  });
  if (!accepted.ok) throw new Error(accepted.error.message);
  const confirmed = applyCommand(accepted.state, 'p0', {
    type: 'confirmTrade', offerId: offered.state.trades[0].id, partnerId: 'p5',
  });
  if (!confirmed.ok) throw new Error(confirmed.error.message);
  expect(confirmed.state.players[0]?.resources).toEqual({ ...emptyOffer(), ore: 1 });
  expect(confirmed.state.players[5]?.resources).toEqual({ ...emptyOffer(), wood: 1 });
  expect(confirmed.state.bank).toEqual(state.bank);
});

describe('robber and discard scenarios', () => {
  it.each([1, 2] as const)('rolls a forced seven, discards, moves the robber and steals under rules version %i', (rulesVersion) => {
    let state = makeGame(3, { rulesVersion });
    setTurn(state, 'p0', { hasRolled: false });
    give(state, 'p0', 'wood', 8);
    give(state, 'p1', 'brick', 8);
    forceDice(state, [3, 4]);

    const roll = applyCommand(state, 'p0', { type: 'rollDice' });
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;
    state = structuredClone(roll.state);
    expect(state.lastDice).toEqual([3, 4]);
    expect(state.phase.kind).toBe('discard');
    if (state.phase.kind !== 'discard') return;
    expect(state.phase.pending).toEqual({ p0: 4, p1: 4 });

    const badDiscard = applyCommand(state, 'p0', {
      type: 'discard',
      resources: { wood: 3 },
    });
    expect(badDiscard.ok).toBe(false);
    if (!badDiscard.ok) expect(badDiscard.error.code).toBe('INVALID_COMMAND');

    const firstDiscard = applyCommand(state, 'p0', {
      type: 'discard',
      resources: { wood: 4 },
    });
    expect(firstDiscard.ok).toBe(true);
    if (!firstDiscard.ok) return;
    state = structuredClone(firstDiscard.state);
    expect(state.phase.kind).toBe('discard');

    const secondDiscard = applyCommand(state, 'p1', {
      type: 'discard',
      resources: { brick: 4 },
    });
    expect(secondDiscard.ok).toBe(true);
    if (!secondDiscard.ok) return;
    state = structuredClone(secondDiscard.state);
    expect(state.phase.kind).toBe('robber');
    expect(state.bank.wood).toBe(15);
    expect(state.bank.brick).toBe(15);

    const { hexId, vertexId } = findHexAndVertex(state);
    state.board.buildings[vertexId] = { playerId: 'p1', kind: 'settlement' };
    give(state, 'p1', 'ore', 1);

    const move = applyCommand(state, 'p0', { type: 'moveRobber', hexId });
    expect(move.ok).toBe(true);
    if (!move.ok) return;
    state = structuredClone(move.state);
    expect(state.phase.kind).toBe('steal');
    if (state.phase.kind !== 'steal') return;
    expect(state.phase.candidates).toContain('p1');

    const steal = applyCommand(state, 'p0', { type: 'steal', targetPlayerId: 'p1' });
    expect(steal.ok).toBe(true);
    if (!steal.ok) return;
    expect(steal.state.phase.kind).toBe('turn');
    const resource = rulesVersion === 1 ? 'ore' : 'brick';
    expect(steal.state.players[0]?.resources[resource]).toBe(1);
    expect(steal.state.players[1]?.resources[resource]).toBe(rulesVersion === 1 ? 0 : 3);
  });

  it('skips robbing a player protected by the friendly robber rule', () => {
    const state = makeGame(3, { friendlyRobber: true });
    setTurn(state, 'p0');
    const { hexId, vertexId } = findHexAndVertex(state);
    state.board.buildings[vertexId] = { playerId: 'p1', kind: 'settlement' };
    give(state, 'p1', 'ore', 1);
    state.phase = { kind: 'robber', playerId: 'p0', reason: 'seven' };

    const move = applyCommand(state, 'p0', { type: 'moveRobber', hexId });
    expect(move.ok).toBe(true);
    if (!move.ok) return;
    expect(move.state.phase.kind).toBe('turn');
    expect(move.state.players[1]?.resources.ore).toBe(1);
  });
});

describe('longest road scenarios', () => {
  it('claims at five roads, retains ties and progress, and transfers both awards', () => {
    const state = makeGame();
    const first = findPath(state, 7);
    const available = structuredClone(state);
    for (const edgeId of first) delete available.board.edges[edgeId];
    const second = findPath(available, 7);
    for (const edgeId of first.slice(0, 4)) state.board.roads[edgeId] = 'p0';
    expect(updateLongestRoad(state)).toBe(false);
    state.board.roads[first[4]!] = 'p0';
    expect(updateLongestRoad(state)).toBe(true);
    expect(state.awards.longestRoad).toBe('p0');
    state.board.roads[first[5]!] = 'p0';
    expect(updateLongestRoad(state)).toBe(false);
    for (const edgeId of second.slice(0, 6)) state.board.roads[edgeId] = 'p1';
    expect(updateLongestRoad(state)).toBe(false);
    expect(state.awards.longestRoad).toBe('p0');
    state.board.roads[second[6]!] = 'p1';
    expect(updateLongestRoad(state)).toBe(true);
    expect(state.awards.longestRoad).toBe('p1');

    state.players[0]!.knightsPlayed = 2;
    expect(updateLargestArmy(state)).toBe(false);
    state.players[0]!.knightsPlayed = 3;
    expect(updateLargestArmy(state)).toBe(true);
    state.players[1]!.knightsPlayed = 3;
    expect(updateLargestArmy(state)).toBe(false);
    expect(state.awards.largestArmy).toBe('p0');
    state.players[1]!.knightsPlayed = 4;
    expect(updateLargestArmy(state)).toBe(true);
    expect(state.awards).toEqual({ longestRoad: 'p1', largestArmy: 'p1' });
  });

  it('awards six connected roads and removes the award when the road is cut', () => {
    const state = makeGame();
    const path = findPath(state, 6);
    for (const edgeId of path) state.board.roads[edgeId] = 'p0';

    expect(longestRoadLength(state, 'p0')).toBe(6);
    expect(updateLongestRoad(state)).toBe(true);
    expect(state.awards.longestRoad).toBe('p0');

    const vertices = pathVertices(state, path);
    const cut = vertices[3];
    expect(cut).toBeTruthy();
    state.board.buildings[cut as VertexId] = { playerId: 'p1', kind: 'settlement' };

    expect(longestRoadLength(state, 'p0')).toBeLessThan(6);
    expect(updateLongestRoad(state)).toBe(true);
    expect(state.awards.longestRoad).toBeNull();
  });
});

describe('development card scenarios', () => {
  it('plays Year of Plenty from the bank', () => {
    const state = makeGame();
    setTurn(state, 'p0');
    state.turnNumber = 2;
    state.players[0]?.devCards.push({ id: 'yop', type: 'yearOfPlenty', boughtOnTurn: 1 });

    const result = applyCommand(state, 'p0', {
      type: 'playYearOfPlenty',
      resources: ['wood', 'ore'],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.players[0]?.resources.wood).toBe(1);
    expect(result.state.players[0]?.resources.ore).toBe(1);
    expect(result.state.bank.wood).toBe(18);
    expect(result.state.bank.ore).toBe(18);
    expect(result.state.players[0]?.devCards).toHaveLength(0);
    expect(result.state.turn.devCardPlayed).toBe(true);
  });

  it('monopolizes a resource from every opponent', () => {
    const state = makeGame();
    setTurn(state, 'p0');
    state.turnNumber = 2;
    state.players[0]?.devCards.push({ id: 'mono', type: 'monopoly', boughtOnTurn: 1 });
    give(state, 'p1', 'wheat', 2);
    give(state, 'p2', 'wheat', 1);

    const result = applyCommand(state, 'p0', { type: 'playMonopoly', resource: 'wheat' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.players[0]?.resources.wheat).toBe(3);
    expect(result.state.players[1]?.resources.wheat).toBe(0);
    expect(result.state.players[2]?.resources.wheat).toBe(0);
    expect(result.state.bank.wheat).toBe(16);
  });

  it('builds two free roads with Road Building', () => {
    let state = makeGame();
    setTurn(state, 'p0', { hasRolled: false });
    state.turnNumber = 2;
    const vertex = Object.values(state.board.vertices)[0];
    if (!vertex) throw new Error('No vertex');
    state.board.buildings[vertex.id] = { playerId: 'p0', kind: 'settlement' };
    state.players[0]?.devCards.push({ id: 'roads', type: 'roadBuilding', boughtOnTurn: 1 });

    const play = applyCommand(state, 'p0', { type: 'playRoadBuilding' });
    expect(play.ok).toBe(true);
    if (!play.ok) return;
    state = structuredClone(play.state);
    expect(state.turn.freeRoads).toBe(2);

    for (let index = 0; index < 2; index += 1) {
      const edgeId = getRoadCandidates(state, 'p0', { setup: false })[0];
      expect(edgeId).toBeTruthy();
      const build = applyCommand(state, 'p0', { type: 'buildRoad', edgeId: edgeId as EdgeId });
      expect(build.ok).toBe(true);
      if (!build.ok) return;
      state = structuredClone(build.state);
    }

    expect(Object.values(state.board.roads).filter((owner) => owner === 'p0')).toHaveLength(2);
    expect(state.turn.freeRoads).toBe(0);
    expect(state.players[0]?.resources.wood).toBe(0);
    expect(state.players[0]?.resources.brick).toBe(0);
  });

  it('counts three knights and awards Largest Army', () => {
    let state = makeGame();
    setTurn(state, 'p0');
    state.turnNumber = 2;
    for (let index = 0; index < 3; index += 1) {
      state.players[0]?.devCards.push({
        id: `knight-${index}`,
        type: 'knight',
        boughtOnTurn: 1,
      });
    }

    for (let index = 0; index < 3; index += 1) {
      if (index > 0) {
        state = structuredClone(state);
        setTurn(state, 'p0');
      }
      const result = applyCommand(state, 'p0', { type: 'playKnight' });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      state = structuredClone(result.state);
      expect(state.players[0]?.knightsPlayed).toBe(index + 1);
    }

    expect(state.awards.largestArmy).toBe('p0');
    expect(state.phase.kind).toBe('robber');
  });

  it.each([10, 11])('wins only when a bought victory-point card reaches the %i-point target', (victoryPoints) => {
    const state = makeGame(3, { victoryPoints });
    setTurn(state, 'p0');
    state.turnNumber = 2;
    const vertices = Object.values(state.board.vertices).slice(0, 5);
    for (let index = 0; index < 4; index += 1) {
      const vertex = vertices[index];
      if (!vertex) throw new Error('No vertex');
      state.board.buildings[vertex.id] = { playerId: 'p0', kind: 'city' };
    }
    const lastVertex = vertices[4];
    if (!lastVertex) throw new Error('No vertex');
    state.board.buildings[lastVertex.id] = { playerId: 'p0', kind: 'settlement' };
    give(state, 'p0', 'sheep', 1);
    give(state, 'p0', 'wheat', 1);
    give(state, 'p0', 'ore', 1);
    state.devDeck[0] = 'victoryPoint';

    expect(calculateVictoryPoints(state, 'p0')).toBe(9);
    const result = applyCommand(state, 'p0', { type: 'buyDevCard' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(calculateVictoryPoints(result.state, 'p0')).toBe(10);
    expect(result.state.phase.kind).toBe(victoryPoints === 10 ? 'gameOver' : 'turn');
    expect(result.state.winnerId).toBe(victoryPoints === 10 ? 'p0' : null);
  });
});

describe('trade and port scenarios', () => {
  it('uses 4:1, 3:1 and 2:1 bank ratios', () => {
    const noPort = makeGame();
    setTurn(noPort, 'p0');
    give(noPort, 'p0', 'wood', 4);
    expect(bestBankRatio(noPort, 'p0', 'wood')).toBe(4);
    const basic = applyCommand(noPort, 'p0', {
      type: 'maritimeTrade',
      give: 'wood',
      receive: 'ore',
    });
    expect(basic.ok).toBe(true);
    if (basic.ok) {
      expect(basic.state.players[0]?.resources.wood).toBe(0);
      expect(basic.state.players[0]?.resources.ore).toBe(1);
      expect(basic.state.bank.wood).toBe(19);
    }

    const threePort = makeGame();
    setTurn(threePort, 'p0');
    const generic = Object.values(threePort.board.ports).find((port) => port.ratio === 3);
    if (!generic) throw new Error('No 3:1 port');
    threePort.board.buildings[generic.vertices[0]] = { playerId: 'p0', kind: 'settlement' };
    give(threePort, 'p0', 'wood', 3);
    expect(bestBankRatio(threePort, 'p0', 'wood')).toBe(3);
    const threeTrade = applyCommand(threePort, 'p0', {
      type: 'maritimeTrade',
      give: 'wood',
      receive: 'ore',
    });
    expect(threeTrade.ok).toBe(true);
    if (threeTrade.ok) expect(threeTrade.state.players[0]?.resources.wood).toBe(0);

    const resourcePort = makeGame();
    setTurn(resourcePort, 'p0');
    const specific = Object.values(resourcePort.board.ports).find(
      (port) => port.ratio === 2 && port.resource !== undefined,
    );
    if (!specific || !specific.resource) throw new Error('No resource port');
    resourcePort.board.buildings[specific.vertices[0]] = {
      playerId: 'p0',
      kind: 'settlement',
    };
    give(resourcePort, 'p0', specific.resource, 2);
    expect(bestBankRatio(resourcePort, 'p0', specific.resource)).toBe(2);
    const specificTrade = applyCommand(resourcePort, 'p0', {
      type: 'maritimeTrade',
      give: specific.resource,
      receive: 'ore',
    });
    expect(specificTrade.ok).toBe(true);
    if (specificTrade.ok) {
      expect(specificTrade.state.players[0]?.resources[specific.resource]).toBe(0);
    }
  });

  it('rejects a bank trade when the bank is empty', () => {
    const state = makeGame();
    setTurn(state, 'p0');
    give(state, 'p0', 'wood', 4);
    state.players[0]!.resources.ore = 19;
    state.bank.ore = 0;
    const result = applyCommand(state, 'p0', {
      type: 'maritimeTrade',
      give: 'wood',
      receive: 'ore',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('BANK_EMPTY');
  });

  it('accepts, declines and cancels domestic offers', () => {
    let state = makeGame(3, { closeDeclinedTrades: true });
    setTurn(state, 'p0');
    give(state, 'p0', 'wood', 2);
    give(state, 'p1', 'ore', 2);
    const offer = emptyOffer();
    offer.wood = 1;
    const request = emptyOffer();
    request.ore = 1;

    const offered = applyCommand(state, 'p0', { type: 'offerTrade', offer, request });
    expect(offered.ok).toBe(true);
    if (!offered.ok) return;
    state = structuredClone(offered.state);
    const tradeId = state.trades[0]?.id;
    expect(tradeId).toBeTruthy();

    const ownResponse = applyCommand(state, 'p0', {
      type: 'respondTrade',
      offerId: tradeId as string,
      accept: true,
    });
    expect(ownResponse.ok).toBe(false);

    const declined = applyCommand(state, 'p1', {
      type: 'respondTrade',
      offerId: tradeId as string,
      accept: false,
    });
    expect(declined.ok).toBe(true);
    if (!declined.ok) return;
    state = structuredClone(declined.state);
    expect(state.trades[0]?.responses.p1).toBe('declined');
    expect(state.trades).toHaveLength(1);

    const rejected = applyCommand(state, 'p2', {
      type: 'respondTrade',
      offerId: tradeId as string,
      accept: false,
    });
    expect(rejected.ok).toBe(true);
    if (rejected.ok) expect(rejected.state.trades).toEqual([]);

    const cancelled = applyCommand(state, 'p0', {
      type: 'cancelTrade',
      offerId: tradeId as string,
    });
    expect(cancelled.ok).toBe(true);
    if (cancelled.ok) expect(cancelled.state.trades).toEqual([]);

    const accepted = applyCommand(
      structuredClone(offered.state),
      'p1',
      { type: 'respondTrade', offerId: tradeId as string, accept: true },
    );
    if (!accepted.ok) throw new Error(accepted.error.message);
    // Accepting only marks the responder as willing; no cards move yet.
    expect(accepted.state.players[0]?.resources.wood).toBe(2);
    expect(accepted.state.players[1]?.resources.ore).toBe(2);
    expect(accepted.state.trades[0]?.responses.p1).toBe('accepted');
    const confirm = { type: 'confirmTrade', offerId: tradeId as string, partnerId: 'p1' } as const;
    expect(getLegalCommands(accepted.state, 'p0')).toContainEqual(confirm);
    expect(applyCommand(accepted.state, 'p1', confirm).ok).toBe(false);

    const confirmed = applyCommand(accepted.state, 'p0', confirm);
    if (!confirmed.ok) throw new Error(confirmed.error.message);
    expect(confirmed.state.players[0]?.resources.wood).toBe(1);
    expect(confirmed.state.players[0]?.resources.ore).toBe(1);
    expect(confirmed.state.players[1]?.resources.wood).toBe(1);
    expect(confirmed.state.players[1]?.resources.ore).toBe(1);
    expect(confirmed.state.trades).toEqual([]);
    expect(confirmed.events.map((event) => event.type)).toContain('tradeCompleted');
  });

  it('lets the proposer choose between several accepting players', () => {
    const state = makeGame(4);
    setTurn(state, 'p0');
    give(state, 'p0', 'wood', 1);
    give(state, 'p1', 'ore', 1);
    give(state, 'p2', 'ore', 1);
    give(state, 'p3', 'ore', 1);
    const offered = applyCommand(state, 'p0', {
      type: 'offerTrade', offer: { ...emptyOffer(), wood: 1 }, request: { ...emptyOffer(), ore: 1 },
    });
    if (!offered.ok || !offered.state.trades[0]) throw new Error('Trade could not be offered');
    const offerId = offered.state.trades[0].id;
    const respond = (from: GameState, playerId: string, accept: boolean) => {
      const result = applyCommand(from, playerId, { type: 'respondTrade', offerId, accept });
      if (!result.ok) throw new Error(result.error.message);
      return result.state;
    };
    let current = respond(offered.state, 'p1', true);
    current = respond(current, 'p2', true);
    current = respond(current, 'p3', false);
    expect(current.trades).toHaveLength(1);

    const confirms = getLegalCommands(current, 'p0').filter((command) => command.type === 'confirmTrade');
    expect(confirms).toEqual([
      { type: 'confirmTrade', offerId, partnerId: 'p1' },
      { type: 'confirmTrade', offerId, partnerId: 'p2' },
    ]);
    // A player who declined, or never accepted, cannot be chosen.
    expect(applyCommand(current, 'p0', { type: 'confirmTrade', offerId, partnerId: 'p3' }).ok).toBe(false);

    // Withdrawing acceptance removes the player from the choice.
    const withdrawn = respond(current, 'p1', false);
    expect(getLegalCommands(withdrawn, 'p0')).not.toContainEqual({ type: 'confirmTrade', offerId, partnerId: 'p1' });

    const confirmed = applyCommand(current, 'p0', { type: 'confirmTrade', offerId, partnerId: 'p2' });
    if (!confirmed.ok) throw new Error(confirmed.error.message);
    expect(confirmed.state.players[0]?.resources.ore).toBe(1);
    expect(confirmed.state.players[1]?.resources.ore).toBe(1);
    expect(confirmed.state.players[2]?.resources.wood).toBe(1);
    expect(confirmed.state.trades).toEqual([]);

    // An accepter who can no longer pay is rejected at confirmation time.
    const broke = structuredClone(current);
    broke.players[1]!.resources.ore = 0;
    broke.bank.ore += 1;
    expect(applyCommand(broke, 'p0', { type: 'confirmTrade', offerId, partnerId: 'p1' }).ok).toBe(false);
  });

  it('honours the domestic trade setting', () => {
    const state = makeGame(3, { allowDomesticTrade: false });
    setTurn(state, 'p0');
    give(state, 'p0', 'wood', 1);
    const offer = emptyOffer();
    offer.wood = 1;
    const request = emptyOffer();
    request.ore = 1;
    const result = applyCommand(state, 'p0', { type: 'offerTrade', offer, request });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('INVALID_COMMAND');
  });

  it('lets an off-turn offer reach only the active bot when enabled', () => {
    const state = makeGame(3, { allowOffersToActiveBot: true, closeDeclinedTrades: true });
    const bot = state.players[1];
    if (!bot) throw new Error('Expected a bot seat');
    bot.isBot = true;
    setTurn(state, 'p1');
    give(state, 'p0', 'wood', 1);
    give(state, 'p1', 'ore', 1);
    give(state, 'p2', 'ore', 1);
    const offer = { ...emptyOffer(), wood: 1 };
    const request = { ...emptyOffer(), ore: 1 };
    const command = { type: 'offerTrade', offer, request } as const;
    const disabled = { ...state, config: { ...state.config, allowOffersToActiveBot: false } };
    expect(applyCommand(disabled, 'p0', command).ok).toBe(false);

    const offered = applyCommand(state, 'p0', command);
    if (!offered.ok || !offered.state.trades[0]) throw new Error('Expected a trade offer');
    const offerId = offered.state.trades[0].id;
    const accept = { type: 'respondTrade', offerId, accept: true } as const;
    expect(getLegalCommands(offered.state, 'p2')).not.toContainEqual(accept);
    expect(applyCommand(offered.state, 'p2', accept).ok).toBe(false);
    // With no expansion network, ore advances a development-card goal; wood does not.
    expect(chooseBotCommand(offered.state, 'p1')).toEqual({ ...accept, accept: false });

    const decline = applyCommand(offered.state, 'p1', { ...accept, accept: false });
    if (!decline.ok) throw new Error('Expected the bot to be able to decline');
    expect(decline.state.trades).toEqual([]);
    expect(chooseBotCommand(decline.state, 'p1')?.type).toBe('endTurn');
    expect(getLegalCommands(offered.state, 'p0')).toContainEqual({ type: 'cancelTrade', offerId });

    const accepted = applyCommand(offered.state, 'p1', accept);
    if (!accepted.ok) throw new Error('Expected the bot to be able to accept');
    expect(accepted.state.trades[0]?.responses.p1).toBe('accepted');
    const confirmed = applyCommand(accepted.state, 'p0', { type: 'confirmTrade', offerId, partnerId: 'p1' });
    if (!confirmed.ok) throw new Error(confirmed.error.message);
    expect(confirmed.state.players[0]?.resources.ore).toBe(1);
    expect(confirmed.state.players[1]?.resources.wood).toBe(1);
    expect(confirmed.state.turn.playerId).toBe('p1');
    expect(confirmed.state.trades).toEqual([]);
  });
});
