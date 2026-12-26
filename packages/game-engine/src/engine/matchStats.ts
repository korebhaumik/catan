import { TERRAIN_RESOURCE } from '../board/topology';
import { emptyResources } from '../model/resources';
import { RESOURCES, type BoardState, type DevCardType, type GameState, type MatchPlayerStats, type MatchStats, type PlayerId, type Resource, type ResourceMap } from '../model/types';
import { countPlayerCities, countPlayerSettlements } from '../rules/placement';
import { longestRoadLength } from '../rules/scoring';

const emptyCards = (): Record<DevCardType, number> => ({
  knight: 0, roadBuilding: 0, yearOfPlenty: 0, monopoly: 0, victoryPoint: 0,
});

function playerStats(state: GameState, id: PlayerId): MatchPlayerStats {
  const settlements = countPlayerSettlements(state.board, id);
  const cities = countPlayerCities(state.board, id) * 2;
  const cards = state.players.find((player) => player.id === id)!.devCards.filter((card) => card.type === 'victoryPoint').length;
  const road = state.awards.longestRoad === id ? 2 : 0;
  const army = state.awards.largestArmy === id ? 2 : 0;
  return {
    vp: { settlements, cities, cards, road, army, total: settlements + cities + cards + road + army },
    gained: emptyResources(), blocked: emptyResources(), stolen: 0, discarded: 0,
    monopolyGained: 0, monopolyLost: 0, plenty: 0,
    trades: { players: 0, bank: 0, ports: 0 }, rolls: 0, sevens: 0, robberMoves: 0,
    targets: Object.fromEntries(state.players.filter((player) => player.id !== id)
      .map((player) => [player.id, { placements: 0, stolen: 0 }])),
    bought: emptyCards(), played: emptyCards(), built: { settlements: 0, cities: 0, roads: 0 },
    longestRoad: longestRoadLength(state, id), knights: state.players.find((player) => player.id === id)!.knightsPlayed,
  };
}

function addGains(stats: MatchPlayerStats, resources?: Partial<ResourceMap>): void {
  if (!resources) return;
  for (const resource of RESOURCES) stats.gained[resource] += resources[resource] ?? 0;
}

export function summarizeMatch(state: GameState): MatchStats {
  const ids = state.players.map((player) => player.id);
  const players = Object.fromEntries(ids.map((id) => [id, playerStats(state, id)]));
  const dice = Array<number>(11).fill(0);
  const progression: MatchStats['progression'] = [];
  const awards: MatchStats['awards'] = [];
  const scores = Object.fromEntries(ids.map((id) => [id, 0]));
  const holders: GameState['awards'] = { longestRoad: null, largestArmy: null };
  const board: BoardState = { ...state.board, buildings: {}, roads: {} };
  const offers = new Map<string, { proposer: PlayerId; offer: ResourceMap; request: ResourceMap }>();
  // The robber starts on desert, which never produces.
  let robberHex: string | undefined;
  let turn = 0;

  for (const event of state.log) {
    if (event.type === 'turnStarted') {
      progression.push({ turn, scores: { ...scores } });
      turn += 1;
      continue;
    }
    const id = event.playerId;
    const stats = id ? players[id] : undefined;
    if (!id || !stats) continue;
    const data = event.data;
    switch (event.type) {
      case 'setupSettlementPlaced':
      case 'settlementBuilt':
      case 'cityBuilt': {
        const city = event.type === 'cityBuilt';
        board.buildings[data?.vertexId as string] = { playerId: id, kind: city ? 'city' : 'settlement' };
        stats.built[city ? 'cities' : 'settlements'] += 1;
        scores[id]! += 1; // A city upgrade replaces a one-point settlement.
        addGains(stats, data?.granted as ResourceMap | undefined);
        break;
      }
      case 'setupRoadPlaced':
      case 'roadBuilt':
        board.roads[data?.edgeId as string] = id;
        stats.built.roads += 1;
        stats.longestRoad = Math.max(stats.longestRoad, longestRoadLength({ board }, id));
        break;
      case 'diceRolled': {
        const total = data?.total as number;
        if (!Number.isInteger(total) || total < 2 || total > 12) break;
        dice[total - 2]! += 1;
        stats.rolls += 1;
        if (total === 7) stats.sevens += 1;
        const tile = robberHex ? board.hexes[robberHex] : undefined;
        if (tile?.token === total && tile.terrain !== 'desert') {
          for (const [vertexId, building] of Object.entries(board.buildings)) {
            if (board.vertices[vertexId]?.hexes.includes(tile.id)) {
              players[building.playerId]!.blocked[TERRAIN_RESOURCE[tile.terrain]] += building.kind === 'city' ? 2 : 1;
            }
          }
        }
        break;
      }
      case 'resourcesProduced':
        for (const playerId of ids) addGains(players[playerId]!, (data?.production as Record<PlayerId, ResourceMap> | undefined)?.[playerId]);
        break;
      case 'robberMoved': {
        // The engine can emit a second notification when nobody is eligible to steal from.
        if (data?.candidates !== undefined || typeof data?.hexId !== 'string') break;
        const hexId = data.hexId;
        robberHex = hexId;
        stats.robberMoves += 1;
        const neighbors = new Set(Object.entries(board.buildings)
          .filter(([vertexId]) => board.vertices[vertexId]?.hexes.includes(hexId))
          .map(([, building]) => building.playerId));
        for (const victim of neighbors) {
          if (stats.targets[victim]) stats.targets[victim].placements += 1;
        }
        break;
      }
      case 'resourceStolen': {
        const victim = data?.victimId as PlayerId;
        const resource = data?.resource as Resource;
        if (!stats.targets[victim] || !RESOURCES.includes(resource)) break;
        stats.targets[victim].stolen += 1;
        stats.gained[resource] += 1;
        players[victim]!.stolen += 1;
        break;
      }
      case 'resourcesDiscarded':
        stats.discarded += (data?.count as number | undefined) ?? 0;
        break;
      case 'tradeOffered':
        offers.set(data?.tradeId as string, { proposer: id, offer: data?.offer as ResourceMap, request: data?.request as ResourceMap });
        break;
      case 'tradeCompleted': {
        const tradeId = data?.tradeId as string;
        const trade = offers.get(tradeId);
        stats.trades.players += 1;
        if (trade) {
          const proposer = players[trade.proposer]!;
          proposer.trades.players += 1;
          // The event carries the cards that moved; the offer may have left some of them open.
          addGains(proposer, (data?.request as ResourceMap | undefined) ?? trade.request);
          addGains(stats, (data?.offer as ResourceMap | undefined) ?? trade.offer);
          offers.delete(tradeId);
        }
        break;
      }
      case 'maritimeTrade': {
        const resource = data?.receive as Resource;
        if (RESOURCES.includes(resource)) stats.gained[resource] += 1;
        stats.trades[data?.ratio === 4 ? 'bank' : 'ports'] += 1;
        break;
      }
      case 'devCardBought': {
        const card = data?.type as DevCardType;
        if (!Object.hasOwn(stats.bought, card)) break;
        stats.bought[card] += 1;
        if (card === 'victoryPoint') scores[id]! += 1;
        break;
      }
      case 'knightPlayed':
        stats.played.knight += 1;
        break;
      case 'roadBuildingStarted':
        stats.played.roadBuilding += 1;
        break;
      case 'yearOfPlentyUsed':
        stats.played.yearOfPlenty += 1;
        for (const resource of (data?.resources as Resource[] | undefined) ?? []) {
          stats.gained[resource] += 1;
          stats.plenty += 1;
        }
        break;
      case 'monopolyUsed': {
        stats.played.monopoly += 1;
        const total = (data?.total as number | undefined) ?? 0;
        const resource = data?.resource as Resource;
        if (RESOURCES.includes(resource)) stats.gained[resource] += total;
        stats.monopolyGained += total;
        if (total > 0) {
          for (const victim of ids) {
            if (victim === id) continue;
            const losses = event.resultsOnly?.monopolyLosses;
            const entry = players[victim]!;
            if (!losses) entry.monopolyLost = null;
            else if (entry.monopolyLost !== null) entry.monopolyLost += losses[victim] ?? 0;
          }
        }
        break;
      }
      case 'longestRoadChanged':
      case 'largestArmyChanged': {
        const award = event.type === 'longestRoadChanged' ? 'longestRoad' : 'largestArmy';
        const previous = holders[award];
        if (previous) scores[previous]! -= 2;
        const holder = (data?.holder as PlayerId | null | undefined) ?? null;
        if (holder) scores[holder]! += 2;
        holders[award] = holder;
        awards.push({ turn, message: event.message });
        break;
      }
    }
  }

  // Anchor the last sample to the final state, including games restored from older snapshots.
  progression.push({ turn: state.turnNumber, scores: Object.fromEntries(ids.map((id) => [id, players[id]!.vp.total])) });
  return { players, dice, progression, awards };
}
