// The isometric view loads on demand, so the flat map never waits for its code or art. The service worker
// still stores both in the background, like every build asset, which keeps this view available offline.
import type { Hex } from '@catan/game-engine';
import { isoArt, preloadIsoArt, type TimeOfDay } from './art';
import { tileArt } from './scenery';
import { sharpen } from './sharp.svelte';

export { default as IsoScene } from './IsoScene.svelte';
export { default as IsoLife } from './IsoLife.svelte';
export { default as Sea } from './Sea.svelte';
export { isoDimensions } from './projection';
export { isStretched, soften } from './sharp.svelte';

/** Names of everything one island shows. */
function islandArt(hexes: readonly Hex[]): string[] {
  const tiles = hexes.flatMap((hex) => [tileArt(hex), `${tileArt(hex)}-crown`]);
  const docks = [0, 1, 2, 3, 4, 5].map((side) => `harbor-${side}`);
  return [
    ...tiles, ...docks, 'settlement', 'city', 'robber', 'joint', 'sails', 'road-upright', 'road-falling', 'road-rising',
    'ship-left', 'ship-right', 'ship-left-owned', 'ship-right-owned', 'cloud-0', 'cloud-1', 'cloud-2',
  ];
}

/** Fetch everything one island shows at a time of day. */
export const prepareIsland = (hexes: readonly Hex[], time: TimeOfDay): Promise<void> =>
  preloadIsoArt(islandArt(hexes).flatMap((name) => isoArt(name, time)?.href ?? []));

/** Show one island in twice the detail, for when the map is enlarged. */
export const sharpenIsland = (hexes: readonly Hex[], time: TimeOfDay): Promise<void> => sharpen(islandArt(hexes), time);
