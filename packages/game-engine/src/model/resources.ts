import { DEFAULT_TABLE_SIZE, RESOURCES, type Resource, type ResourceMap } from './types';

export function bankSupply(playerCount: number): number {
  return playerCount > DEFAULT_TABLE_SIZE ? 24 : 19;
}

export function emptyResources(): ResourceMap {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

export function cloneResources(resources: ResourceMap): ResourceMap {
  return { ...resources };
}

export function resourceTotal(resources: ResourceMap): number {
  return RESOURCES.reduce((total, resource) => total + resources[resource], 0);
}

export function canAfford(have: ResourceMap, cost: ResourceMap): boolean {
  return RESOURCES.every((resource) => have[resource] >= cost[resource]);
}

export function addResources(target: ResourceMap, delta: ResourceMap): void {
  for (const resource of RESOURCES) target[resource] += delta[resource];
}

export function subtractResources(target: ResourceMap, delta: ResourceMap): void {
  for (const resource of RESOURCES) target[resource] -= delta[resource];
}

export function hasResources(have: ResourceMap, want: ResourceMap): boolean {
  return RESOURCES.every((resource) => have[resource] >= want[resource]);
}

export function resourceEntries(resources: ResourceMap): Array<[Resource, number]> {
  return RESOURCES.map((resource) => [resource, resources[resource]]);
}

export function isEmptyResourceMap(resources: ResourceMap): boolean {
  return resourceTotal(resources) === 0;
}
