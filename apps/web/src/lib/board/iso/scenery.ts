import type { Hex, Terrain } from '@catan/game-engine';

/** Same rule as the flat board, so a tile keeps its variant in both views. */
export const tileArt = ({ terrain, q, r }: Pick<Hex, 'terrain' | 'q' | 'r'>) => `tile-${terrain}-${Math.abs(q * 2 + r) % 3}`;

type Spot = { x: number; y: number };

/** Chimneys and kilns on the baked tiles, on screen relative to the tile's centre. */
const chimneys: Partial<Record<`tile-${Terrain}-${number}`, Spot>> = {
  'tile-forest-1': { x: 29, y: -8 },
  'tile-field-1': { x: 27, y: -23 },
  'tile-hill-0': { x: 27, y: -5 },
  'tile-hill-1': { x: -27, y: -5 },
  'tile-hill-2': { x: -24, y: -3 },
};
export const chimney = (name: string): Spot | undefined => chimneys[name as keyof typeof chimneys];
/** Top of the cottage chimney, relative to its corner. */
export const COTTAGE_CHIMNEY: Spot = { x: -2, y: -28 };

/** The windmill and the axle its sails turn on. */
export const MILL_TILE = 'tile-field-0';
export const MILL_AXLE: Spot = { x: -30.8, y: -23.3 };
