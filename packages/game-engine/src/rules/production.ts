import type { GameState, PlayerId, Resource, ResourceMap, VertexId } from '../model/types';
import { RESOURCES } from '../model/types';
import { emptyResources, resourceTotal } from '../model/resources';
import { calculatePublicVictoryPoints, calculateVictoryPoints } from './scoring';
import { nextInt } from '../rng';
import { TERRAIN_RESOURCE } from '../board/topology';

export interface ProductionResult {
  dice: [number, number];
  production: Record<PlayerId, ResourceMap>;
  blockedResources: Resource[];
}

export function rollDice(state: GameState): [number, number] {
  return [nextInt(state.rng, 6) + 1, nextInt(state.rng, 6) + 1];
}

export function produceResources(state: GameState, diceTotal: number): ProductionResult {
  const production: Record<PlayerId, ResourceMap> = {};
  for (const player of state.players) production[player.id] = emptyResources();

  const demand: ResourceMap = emptyResources();

  for (const hex of Object.values(state.board.hexes)) {
    if (hex.token !== diceTotal) continue;
    if (hex.id === state.board.robberHex) continue;
    if (hex.terrain === 'desert') continue;
    const resource = TERRAIN_RESOURCE[hex.terrain];
    for (const vertexId of Object.keys(state.board.vertices)) {
      const vertex = state.board.vertices[vertexId];
      if (!vertex?.hexes.includes(hex.id)) continue;
      const building = state.board.buildings[vertexId];
      if (!building) continue;
      const amount = building.kind === 'city' ? 2 : 1;
      const playerProduction = production[building.playerId];
      if (!playerProduction) continue;
      playerProduction[resource] += amount;
      demand[resource] += amount;
    }
  }

  const blockedResources: Resource[] = [];
  for (const resource of RESOURCES) {
    if (demand[resource] === 0) continue;
    if (state.config.bankScarcity && state.bank[resource] < demand[resource]) {
      blockedResources.push(resource);
      const recipients = state.players.filter((player) => production[player.id]![resource] > 0);
      if (state.config.rulesVersion === 2 && recipients.length === 1) {
        production[recipients[0]!.id]![resource] = state.bank[resource];
      } else {
        for (const player of state.players) production[player.id]![resource] = 0;
      }
    }
  }

  for (const player of state.players) {
    const playerProduction = production[player.id];
    if (!playerProduction) continue;
    for (const resource of RESOURCES) {
      const amount = playerProduction[resource];
      if (amount <= 0) continue;
      player.resources[resource] += amount;
      if (state.config.bankScarcity) state.bank[resource] -= amount;
    }
  }

  return { dice: [0, 0], production, blockedResources };
}

export function grantStartingResources(state: GameState, playerId: PlayerId, vertexId: VertexId): ResourceMap {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const granted = emptyResources();
  if (!player) return granted;
  const vertex = state.board.vertices[vertexId];
  if (!vertex) return granted;
  for (const hexId of vertex.hexes) {
    const hex = state.board.hexes[hexId];
    if (!hex || hex.terrain === 'desert') continue;
    const resource = TERRAIN_RESOURCE[hex.terrain];
    granted[resource] += 1;
    player.resources[resource] += 1;
    if (state.config.bankScarcity) state.bank[resource] -= 1;
  }
  return granted;
}

export function discardAmountForHand(state: GameState, playerId: PlayerId): number {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return 0;
  const total = resourceTotal(player.resources);
  if (total <= state.config.discardLimit) return 0;
  return Math.floor(total / 2);
}

export function robberCandidates(state: GameState, robberId: PlayerId, hexId: string): PlayerId[] {
  const hex = state.board.hexes[hexId];
  if (!hex) return [];
  const candidates: PlayerId[] = [];
  for (const vertexId of Object.keys(state.board.vertices)) {
    const vertex = state.board.vertices[vertexId];
    if (!vertex?.hexes.includes(hexId)) continue;
    const building = state.board.buildings[vertexId];
    if (!building) continue;
    if (building.playerId === robberId) continue;
    if (candidates.includes(building.playerId)) continue;
    const player = state.players.find((candidate) => candidate.id === building.playerId);
    if (!player || resourceTotal(player.resources) === 0) continue;
    if (state.config.friendlyRobber) {
      const points = state.config.rulesVersion === 2
        ? calculatePublicVictoryPoints(state, player.id)
        : calculateVictoryPoints(state, player.id);
      if (points <= 2) continue;
    }
    candidates.push(player.id);
  }
  return candidates;
}

export function stealRandomResource(state: GameState, thiefId: PlayerId, victimId: PlayerId): Resource | null {
  const victim = state.players.find((candidate) => candidate.id === victimId);
  const thief = state.players.find((candidate) => candidate.id === thiefId);
  if (!victim || !thief) return null;
  if (state.config.rulesVersion === 2) {
    const total = resourceTotal(victim.resources);
    if (total === 0) return null;
    let cardIndex = nextInt(state.rng, total);
    for (const resource of RESOURCES) {
      if (cardIndex < victim.resources[resource]) {
        victim.resources[resource] -= 1;
        thief.resources[resource] += 1;
        return resource;
      }
      cardIndex -= victim.resources[resource];
    }
    return null;
  }
  const available = RESOURCES.filter((resource) => victim.resources[resource] > 0);
  if (available.length === 0) return null;
  const resource = available[nextInt(state.rng, available.length)];
  if (!resource) return null;
  victim.resources[resource] -= 1;
  thief.resources[resource] += 1;
  return resource;
}
