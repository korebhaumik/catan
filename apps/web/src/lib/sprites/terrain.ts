import type { Terrain } from '@catan/game-engine';
import { bitmap, cactus, compile, oak, peak, pine, sheet, sheep, wheat, type Bitmap } from './art';

const ground: Record<Terrain, [string, string, string, string]> = {
  forest: ['g', 'f', 'l', 'm'],
  pasture: ['m', 'l', 'h', 'i'],
  field: ['a', 'w', 'y', 'i'],
  hill: ['o', 'r', 'c', 't'],
  mountain: ['s', 'd', 'z', 'n'],
  desert: ['t', 'a', 'p', 'i'],
};

const patches: Record<Terrain, Bitmap[]> = {
  forest: [pine, oak, pine],
  pasture: [sheep, bitmap('..h.. .hih. lmmlm'), sheep],
  field: [wheat, bitmap('..y.. .yay. yayay .ab..'), wheat],
  hill: [bitmap('...cr... ..ccor.. .ccoorb. cooorrbb .rrbbb..'), bitmap('...z.. ..x... .coor. .oror. .rxyr. .bxxx.'), bitmap('..ccr.. .coorb. .rrrbb.')],
  mountain: [peak, bitmap('..zz. .znzs zzssd .zsd.'), peak],
  desert: [cactus, bitmap('..ppp.. .piiip. .pxpxp. ..ptp.. ...p...'), cactus],
};

function makeTerrain(terrain: Terrain, variant: number) {
  const [base, shade, light, bright] = ground[terrain];
  const tile = sheet(48, 56, base);
  let seed = 29 + variant * 451;
  function rand(size: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) % size;
  }

  for (let i = 0; i < 62; i++) {
    const x = rand(48), y = rand(56);
    tile.rect(x, y, 1 + rand(7), 1 + rand(2), i % 3 ? light : shade);
    if (i % 6 === 0) tile.rect(x + 1, y + 1, 1, 1, bright);
  }

  const positions = [
    [17, 6], [25, 10], [10, 14], [32, 16], [4, 23], [37, 26],
    [8, 33], [31, 34], [15, 41], [25, 44],
  ];
  positions.forEach(([x, y], i) => {
    if (terrain === 'desert' && i % 2) return;
    const decoration = patches[terrain][(i + variant) % 3];
    const dx = x + rand(4) - 2, dy = y + rand(4) - 2;
    tile.rect(dx + 1, dy + decoration.length - 1, decoration[0].length, 2, shade);
    tile.stamp(decoration, dx, dy);
  });

  if (terrain === 'field') {
    for (let i = 0; i < 6; i++) tile.rect(11 + i * 3, 43 + i, 2, 5, shade);
  }
  return compile(tile.rows());
}

export const terrains = Object.fromEntries(
  (Object.keys(ground) as Terrain[]).map((terrain) => [
    terrain, Array.from({ length: 3 }, (_, index) => makeTerrain(terrain, index)),
  ]),
) as Record<Terrain, ReturnType<typeof compile>[]>;
