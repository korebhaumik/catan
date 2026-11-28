import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, emptyResources, toView, type GameEvent } from '../src';
import { TERRAIN_RESOURCE } from '../src/board/topology';

function game() {
  return createGame({
    gameId: 'match-results', seed: 'match-results',
    players: [
      { id: 'a', name: 'Ada', color: 'red' },
      { id: 'b', name: 'Boris', color: 'teal' },
      { id: 'c', name: 'Cleo', color: 'purple' },
    ],
  });
}

describe('final match statistics', () => {
  it('reconstructs production denied, trades, targets, and points at the end of each turn', () => {
    const state = game();
    const hex = Object.values(state.board.hexes).find((tile) => tile.terrain !== 'desert' && tile.token !== null)!;
    if (hex.terrain === 'desert') throw new Error('Expected a producing tile');
    const resource = TERRAIN_RESOURCE[hex.terrain];
    const [first, second] = Object.values(state.board.vertices).filter((vertex) => vertex.hexes.includes(hex.id));
    const emit = (type: GameEvent['type'], playerId: string, data: GameEvent['data'] = {}) => {
      state.log.push({ seq: ++state.seq, type, playerId, data, message: type });
    };
    emit('setupSettlementPlaced', 'b', { vertexId: first!.id, granted: { wood: 1 } });
    emit('setupSettlementPlaced', 'b', { vertexId: second!.id });
    emit('turnStarted', 'a');
    emit('cityBuilt', 'b', { vertexId: first!.id });
    state.board.buildings[first!.id] = { kind: 'city', playerId: 'b' };
    state.board.buildings[second!.id] = { kind: 'settlement', playerId: 'b' };
    emit('robberMoved', 'a', { hexId: hex.id });
    emit('robberMoved', 'a', { hexId: hex.id, candidates: [] });
    emit('resourceStolen', 'a', { victimId: 'b', resource: 'ore' });
    emit('diceRolled', 'a', { total: hex.token });
    emit('resourcesProduced', 'a', { production: { a: { sheep: 1 } } });
    emit('tradeOffered', 'b', { tradeId: 'deal', offer: { wood: 2 }, request: { ore: 1 } });
    emit('tradeAccepted', 'a', { tradeId: 'deal' });
    emit('tradeCompleted', 'a', { tradeId: 'deal', proposerId: 'b' });
    emit('maritimeTrade', 'a', { ratio: 4, receive: 'wheat' });
    emit('maritimeTrade', 'b', { ratio: 2, receive: 'brick' });
    emit('yearOfPlentyUsed', 'a', { resources: ['wood', 'wood'] });
    emit('devCardBought', 'b', { type: 'victoryPoint' });
    state.players[1]!.devCards.push({ id: 'vp', type: 'victoryPoint', boughtOnTurn: 1 });
    emit('longestRoadChanged', 'b', { holder: 'b' });
    emit('turnStarted', 'b');
    emit('diceRolled', 'b', { total: 7 });
    emit('resourcesDiscarded', 'b', { count: 4 });
    emit('longestRoadChanged', 'b', { holder: null });
    state.turnNumber = 2;
    state.phase = { kind: 'gameOver', winnerId: 'b' };
    state.winnerId = 'b';

    const result = toView(state, 'a').results!;
    expect(result.dice[(hex.token as number) - 2]).toBe(1);
    expect(result.dice[5]).toBe(1);
    expect(result.players.a).toMatchObject({
      robberMoves: 1, rolls: 1, targets: { b: { placements: 1, stolen: 1 } },
      trades: { players: 1, bank: 1, ports: 0 }, plenty: 2,
      gained: { ...emptyResources(), wood: 4, ore: 1, sheep: 1, wheat: 1 },
    });
    expect(result.players.b).toMatchObject({
      stolen: 1, discarded: 4, sevens: 1, built: { settlements: 2, cities: 1 },
      gained: { wood: 1, ore: 1, brick: 1 }, trades: { players: 1, bank: 0, ports: 1 },
      vp: { settlements: 1, cities: 2, cards: 1, road: 0, army: 0, total: 4 },
    });
    expect(result.players.b!.blocked[resource]).toBe(3);
    expect(result.progression.map((row) => [row.turn, row.scores.b])).toEqual([[0, 2], [1, 6], [2, 4]]);
    expect(result.awards.map((award) => award.turn)).toEqual([1, 2]);
    expect(toView(state, 'b').results).toEqual(result);
  });

  it('keeps Monopoly contributions private until the match ends', () => {
    const state = game();
    state.turnNumber = 2;
    state.turn = { ...state.turn, hasRolled: true };
    state.phase = { kind: 'turn', ...state.turn };
    state.players[0]!.devCards.push({ id: 'mono', type: 'monopoly', boughtOnTurn: 1 });
    state.players[1]!.resources.ore = 3;
    state.players[2]!.resources.ore = 2;
    state.bank.ore -= 5;
    const played = applyCommand(state, 'a', { type: 'playMonopoly', resource: 'ore' });
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    for (const viewer of ['a', 'b', 'c', null]) {
      const view = toView(played.state, viewer);
      expect(view.results).toBeUndefined();
      expect(view.log.at(-1)).not.toHaveProperty('resultsOnly');
    }
    const finished = { ...played.state, phase: { kind: 'gameOver' as const, winnerId: 'a' }, winnerId: 'a' };
    const result = toView(finished, null).results!;
    expect(result.players.a).toMatchObject({ monopolyGained: 5, gained: { ore: 5 }, played: { monopoly: 1 } });
    expect(result.players.b!.monopolyLost).toBe(3);
    expect(result.players.c!.monopolyLost).toBe(2);
    const legacy = { ...finished, log: finished.log.map(({ resultsOnly: _resultsOnly, ...event }) => event) };
    expect(toView(legacy, null).results?.players.b?.monopolyLost).toBeNull();
  });
});
