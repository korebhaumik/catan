import { describe, expect, it } from 'vitest';
import { createGame, longestRoadLength, updateLargestArmy, updateLongestRoad } from '../src';

function makeGame() {
  return createGame({
    gameId: 'award-audit', seed: 'award-audit',
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
}

describe('road cycles and award ties', () => {
  it.each(['settlement', 'city'] as const)('counts a cycle with a tail, stopping at an opposing %s', (kind) => {
    const state = makeGame();
    const hex = state.board.hexes['h:0,0']!;
    const ring = Object.values(state.board.edges).filter((edge) => edge.hexes.includes(hex.id));
    for (const edge of ring) state.board.roads[edge.id] = 'p0';
    const anchor = state.board.vertices[ring[0]!.v1]!;
    const tail = anchor.edges.find((id) => !ring.some((edge) => edge.id === id))!;
    state.board.roads[tail] = 'p0';
    expect(longestRoadLength(state, 'p0')).toBe(7);
    state.board.buildings[anchor.id] = { playerId: 'p0', kind };
    expect(longestRoadLength(state, 'p0')).toBe(7);
    state.board.buildings[anchor.id]!.playerId = 'p1';
    expect(longestRoadLength(state, 'p0')).toBe(6);
  });

  it('counts shared-loop edges once, allowing revisited junctions but respecting a cut', () => {
    const state = makeGame();
    const first = 'h:0,0';
    const second = 'h:1,0';
    const roads = Object.values(state.board.edges).filter((edge) => edge.hexes.includes(first) || edge.hexes.includes(second));
    expect(roads).toHaveLength(11);
    for (const edge of roads) state.board.roads[edge.id] = 'p0';
    expect(longestRoadLength(state, 'p0')).toBe(11);
    const shared = roads.find((edge) => edge.hexes.includes(first) && edge.hexes.includes(second))!;
    state.board.buildings[shared.v1] = { playerId: 'p1', kind: 'settlement' };
    expect(longestRoadLength(state, 'p0')).toBe(10);
  });

  it('leaves equal eligible roads unclaimed without an incumbent, then retains an incumbent', () => {
    const state = makeGame();
    for (const [hexId, playerId] of [['h:-2,0', 'p0'], ['h:2,0', 'p1']] as const) {
      for (const edge of Object.values(state.board.edges).filter((edge) => edge.hexes.includes(hexId))) {
        state.board.roads[edge.id] = playerId;
      }
    }
    expect(longestRoadLength(state, 'p0')).toBe(6);
    expect(longestRoadLength(state, 'p1')).toBe(6);
    expect(updateLongestRoad(state)).toBe(false);
    expect(state.awards.longestRoad).toBeNull();
    state.awards.longestRoad = 'p0';
    expect(updateLongestRoad(state)).toBe(false);
    expect(state.awards.longestRoad).toBe('p0');
  });

  it('requires three knights, leaves an initial tie unclaimed, and transfers only to a larger army', () => {
    const state = makeGame();
    state.players[0]!.knightsPlayed = 2;
    expect(updateLargestArmy(state)).toBe(false);
    state.players[0]!.knightsPlayed = 3;
    state.players[1]!.knightsPlayed = 3;
    expect(updateLargestArmy(state)).toBe(false);
    expect(state.awards.largestArmy).toBeNull();
    state.awards.largestArmy = 'p0';
    expect(updateLargestArmy(state)).toBe(false);
    state.players[1]!.knightsPlayed = 4;
    expect(updateLargestArmy(state)).toBe(true);
    expect(state.awards.largestArmy).toBe('p1');
  });
});
