// The isometric view loads on demand, so the flat map never waits for its code or art. The service worker
// still stores both in the background, like every build asset, which keeps this view available offline.
import type { Hex } from '@catan/game-engine';
import { preloadIsoArt, type TimeOfDay } from './art';
import { tileArt } from './scenery';

export { default as IsoScene } from './IsoScene.svelte';
export { default as IsoLife } from './IsoLife.svelte';
export { default as Sea } from './Sea.svelte';
export { isoDimensions } from './projection';

/** Fetch everything one island shows at a time of day. */
export function prepareIsland(hexes: readonly Hex[], time: TimeOfDay): Promise<void> {
  const tiles = hexes.flatMap((hex) => [tileArt(hex), `${tileArt(hex)}-crown`]);
  const docks = [0, 1, 2, 3, 4, 5].map((side) => `harbor-${side}`);
  return preloadIsoArt([
    ...tiles, ...docks, 'settlement', 'city', 'robber', 'joint', 'sails', 'road-upright', 'road-falling', 'road-rising',
    'ship-left', 'ship-right', 'ship-left-owned', 'ship-right-owned', 'cloud-0', 'cloud-1', 'cloud-2',
  ], time);
}
