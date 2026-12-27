import type { Terrain } from '../../../../packages/game-engine/src/model/types.ts';
import { ball, box, cactus, disc, fence, haystack, house, lantern, oak, palm, pine, rock, sheep, shingles, vary } from './models.ts';
import { px } from './palette.ts';
import { HEX_HALF, HEX_RADIUS, VOXEL, Volume, cornerDistance, edgeDistance, glow, mix, noise, random, type Rgb } from './volume.ts';

/** Height of the flat ground above the sea, in voxels and world units. */
export const GROUND = 8;
export const LAND = GROUND * VOXEL;
export const TERRAINS: Terrain[] = ['forest', 'pasture', 'field', 'hill', 'mountain', 'desert'];

type Point = [number, number];
type Rand = () => number;

const step = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where the number token stands. Scenery stays out of it. */
const token = (x: number, y: number, margin = 0) => Math.hypot(x / (21 + margin), (y + 3) / (17 + margin));
/** Room for a building on each corner and a road on each edge. */
const clearOf = (x: number, y: number, edge: number, corner: number) => edgeDistance(x, y) > edge && cornerDistance(x, y) > corner;

/** Tallest scenery, in voxels, that does not hide a road or building behind the tile. */
export function headroom(x: number, y: number, overlap = 7) {
  const behind = y + HEX_RADIUS - Math.abs(x) / Math.sqrt(3);
  const roof = (.577 * behind + overlap) / .8165;
  const front = y > 0 && Math.abs(x) < 24 ? (.577 * y - 8) / .8165 : Infinity;
  return Math.floor(Math.max(0, Math.min(roof, front, 45)) / VOXEL);
}

function scatter(rand: Rand, count: number, gap: number, accept: (x: number, y: number) => boolean): Point[] {
  const points: Point[] = [];
  for (let attempt = 0; attempt < count * 60 && points.length < count; attempt++) {
    const x = (rand() * 2 - 1) * HEX_HALF, y = (rand() * 2 - 1) * HEX_RADIUS;
    if (accept(x, y) && points.every(([a, b]) => Math.hypot(a - x, b - y) >= gap)) points.push([x, y]);
  }
  return points.sort((a, b) => a[1] - b[1]);
}

interface Ground {
  base: Rgb; patch: Rgb; fleck: Rgb; soil: Rgb[];
  /** Extra ground height in voxels. */
  relief?: (x: number, y: number) => number;
  top?: (x: number, y: number, height: number) => Rgb | null;
  path?: Rgb;
  /** Share of bright single cubes. */
  flecks?: number;
}

function island(spec: Ground, rand: Rand, seed: number): Volume {
  const volume = new Volume(63, 60);
  const path = spec.path ?? mix(px('tan'), px('paper'), .45);
  volume.columns((x, y, i, j) => {
    const edge = edgeDistance(x, y);
    if (edge < -1.1) return;
    const settle = step(5, 15, edge) * step(13, 24, cornerDistance(x, y)) * step(.95, 1.35, token(x, y));
    const height = GROUND + Math.max(0, Math.round((spec.relief?.(x, y) ?? 0) * settle));
    const patches = noise(x / 9 + seed, y / 9, seed);
    let top = mix(spec.base, spec.patch, step(.35, .75, patches));
    if (rand() < (spec.flecks ?? .06)) top = mix(top, spec.fleck, .6);
    top = spec.top?.(x, y, height) ?? top;
    const worn = 3.5 + (noise(x / 5, y / 5, 9 + seed) - .5) * 2.6;
    if (edge < worn) top = rand() < .12 ? mix(path, spec.base, .55) : mix(path, spec.soil[0]!, rand() * .25);
    for (let k = 0; k < height; k++) {
      const depth = height - 1 - k;
      const overhang = 1 + Math.floor(rand() * 1.8);
      let color: Rgb;
      if (depth === 0) color = top;
      else if (depth <= overhang && k > GROUND - 4) color = mix(edge < worn ? spec.base : top, spec.soil[0]!, .18);
      else {
        const band = Math.floor(k + noise(x / 11, y / 11, 3 + seed) * 2.4);
        color = spec.soil[band % spec.soil.length]!;
      }
      // The waterline is dark and wet.
      if (k === 0) color = mix(color, px('deep'), .62);
      if (k === 1) color = mix(color, px('deep'), .25);
      volume.put(i, j, k, vary(color, rand, depth === 0 ? .06 : .1));
    }
  });
  return volume;
}

/** Repaint a flat pool into the ground. */
function pool(volume: Volume, [cx, cy]: Point, rx: number, ry: number, rand: Rand, bank: Rgb) {
  volume.columns((x, y, i, j) => {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (noise(x / 5, y / 5, 21) - .5) * .35;
    if (d > 1.22) return;
    for (let k = GROUND; k < volume.nz; k++) volume.clear(i, j, k);
    if (d > 1) { volume.put(i, j, GROUND - 1, vary(bank, rand, .1)); return; }
    volume.clear(i, j, GROUND - 1);
    const shine = noise(x / 6, y / 2.4, 4) > .66;
    volume.put(i, j, GROUND - 2, shine ? mix(px('foam'), px('snow'), .5) : mix(px('surf'), px('foam'), (1 - d) * .1 + rand() * .2 + d * .35));
  });
}

function flowers(volume: Volume, rand: Rand, count: number, colors: Rgb[]) {
  for (const [x, y] of scatter(rand, count, 3, (a, b) => edgeDistance(a, b) > 6 && token(a, b) > 1)) {
    volume.stand(x, y, (put) => put(0, 0, 0, colors[Math.floor(rand() * colors.length)]!));
  }
}

const SOIL = [px('wood'), px('bark'), mix(px('bark'), px('wood'), .6), mix(px('stone'), px('wood'), .55), px('bark'), mix(px('stone'), px('bark'), .5)];

// ---------- Forest ----------
function forest(variant: number, rand: Rand) {
  const volume = island({
    base: mix(px('forest'), px('leaf'), .55), patch: mix(px('leaf'), px('grass'), .3), fleck: px('lime'), soil: SOIL,
    relief: (x, y) => noise(x / 17, y / 17, 40 + variant) * 3.4,
  }, rand, variant * 7);
  const cabin: Point = variant === 1 ? [30, 15] : [-99, -99];
  const stream: Point = variant === 2 ? [-29, 14] : [-99, -99];
  if (variant === 2) pool(volume, stream, 11, 8, rand, mix(px('leaf'), px('tan'), .5));
  const free = (x: number, y: number) => token(x, y) > 1.18 && clearOf(x, y, 8, 18)
    && Math.hypot(x - cabin[0], y - cabin[1]) > 14 && Math.hypot((x - stream[0]) / 1.3, y - stream[1]) > 12;
  const spots = scatter(rand, 46, 6.6, free);
  spots.forEach(([x, y], index) => {
    const room = headroom(x, y);
    const levels = Math.min(room, 11 + Math.floor(rand() * 9));
    if (levels < 6) { if (room > 2) volume.stand(x, y, (put) => ball(put, [0, 0, 0], 1.8, (_i, _j, k) => k < 0 ? null : vary(px('leaf'), rand, .15))); return; }
    if (index % 6 === 3) volume.stand(x, y, (put) => oak(put, rand, 2.9, rand() < .4 ? 'amber' : 'green', 3));
    else volume.stand(x, y, (put) => pine(put, rand, levels, 2.4 + levels * .11));
  });
  if (variant === 1) {
    volume.stand(...cabin, (put) => house(put, rand, {
      wide: 8, deep: 7, tall: 4, wall: mix(px('wood'), px('tan'), .3), roof: shingles(px('bark'), mix(px('forest'), px('leaf'), .6)), ridge: 'i', chimney: true,
    }), GROUND);
    volume.stand(18, 28, (put) => {
      for (let row = 0; row < 3; row++) for (let log = 0; log < 3 - row; log++) for (let j = 0; j < 5; j++) {
        put(log * 1 + row * .5, j, row, j === 4 ? px('tan') : vary(px('wood'), rand, .1));
      }
    }, GROUND);
  }
  if (variant === 0) for (const [x, y] of [[-20, 27], [8, 30], [24, 20]] as Point[]) {
    volume.stand(x, y, (put) => { disc(put, 0, 1.2, px('bark')); disc(put, 1, 1.2, (i, j) => i || j ? px('tan') : px('paper')); });
  }
  if (variant === 2) for (const [x, y] of [[-15, 27], [19, 25]] as Point[]) volume.stand(x, y, (put) => rock(put, rand, 2.2, mix(px('stone'), px('grass'), .3)));
  flowers(volume, rand, 12, [px('coral'), px('ivory'), px('gold')]);
  return volume;
}

// ---------- Pasture ----------
function pasture(variant: number, rand: Rand) {
  const volume = island({
    base: mix(px('grass'), px('lime'), .28), patch: px('grass'), fleck: px('lime'), soil: SOIL,
    relief: (x, y) => noise(x / 20, y / 20, 70 + variant) * 5.2 - .8,
    top: (x, y) => noise(x / 3.2, y / 9, 12) > .8 ? mix(px('grass'), px('leaf'), .5) : null,
  }, rand, 20 + variant * 5);
  const flock: Point[][] = [
    [[-30, 6], [-24, 22], [26, 24], [34, -6], [10, 33]],
    [[-32, 2], [-20, 25], [6, 33], [-27, -16]],
    [[31, 6], [20, 28], [-16, 28], [-34, -4], [30, -14]],
  ];
  if (variant === 0) {
    fence(volume, [-40, -14], [-14, -40]);
    fence(volume, [14, -40], [40, -14]);
    volume.stand(-22, -24, (put) => oak(put, rand, 4.1, 'green', 4));
    volume.stand(26, -22, (put) => oak(put, rand, 3.2, 'olive', 3));
    volume.stand(4, -34, (put) => oak(put, rand, 2.7, 'olive', 3));
  }
  if (variant === 1) {
    volume.stand(27, -8, (put) => house(put, rand, {
      wide: 9, deep: 7, tall: 5, wall: mix(px('red'), px('clay'), .35), timber: px('ivory'),
      roof: shingles(px('slate'), mix(px('slate'), px('stone'), .5)), ridge: 'j', door: 'left',
    }));
    fence(volume, [16, 27], [40, 12]);
    volume.stand(-14, -34, (put) => oak(put, rand, 3.6, 'green', 3));
    volume.stand(-32, -14, (put) => oak(put, rand, 2.8, 'olive', 3));
    for (const [x, y] of [[29, 19], [22, 22]] as Point[]) volume.stand(x, y, (put) => haystack(put, rand, 2.1));
  }
  if (variant === 2) {
    pool(volume, [-28, 14], 13, 8, rand, mix(px('tan'), px('grass'), .4));
    volume.stand(-24, -24, (put) => oak(put, rand, 4.2, 'olive', 4));
    volume.stand(10, -36, (put) => oak(put, rand, 3, 'green', 3));
    volume.stand(24, -28, (put) => pine(put, rand, 13, 3.6));
    volume.stand(-38, 3, (put) => rock(put, rand, 2));
  }
  flock[variant]!.forEach(([x, y], index) => volume.stand(x, y, (put) => sheep(put, rand, index % 2 === 0)));
  flowers(volume, rand, 30, [px('ivory'), px('gold'), px('coral'), px('ivory')]);
  return volume;
}

// ---------- Grain ----------
export const MILL: Point = [-25, -9];
/** Height of the windmill's axle above the ground, in voxels. */
export const MILL_HUB = 17;

function field(variant: number, rand: Rand) {
  const clearing: Record<number, [Point, number]> = { 0: [MILL, 9], 1: [[27, -8], 13], 2: [[-26, 14], 8] };
  const [spot, room] = clearing[variant]!;
  const lane = (x: number, y: number) => {
    // Rows follow a different direction on each side of the tile, like a patchwork.
    const flip = (variant + (x > 4 ? 1 : 0)) % 2;
    return flip ? (x + y) * Math.SQRT1_2 : (y - x) * Math.SQRT1_2;
  };
  const grows = (x: number, y: number) => token(x, y) > 1.12 && clearOf(x, y, 6.5, 15) && Math.hypot(x - spot[0], y - spot[1]) > room
    && Math.abs(x - 4 - noise(y / 9, 2) * 3) > 1.7;
  const volume = island({
    base: mix(px('amber'), px('tan'), .5), patch: px('amber'), fleck: px('gold'), soil: SOIL,
    top: (x, y) => grows(x, y) ? mix(px('wood'), px('amber'), .5) : null,
  }, rand, 40 + variant * 3);
  volume.columns((x, y, i, j) => {
    if (!grows(x, y)) return;
    const row = ((Math.floor(lane(x, y) / VOXEL) % 4) + 4) % 4;
    if (row === 3) return;
    const sway = noise(x / 13, y / 13, 60 + variant);
    const levels = Math.min(headroom(x, y), 1 + Math.round(sway * 4.2 + rand() * .9) - (row === 1 ? 0 : 1));
    for (let k = 0; k < levels; k++) {
      const tip = k === levels - 1;
      volume.put(i, j, GROUND + k, vary(tip ? mix(mix(px('amber'), px('gold'), .72), px('ivory'), sway * .16) : mix(px('amber'), px('gold'), .1 + k * .14), rand, .09));
    }
  });
  if (variant === 0) {
    volume.stand(...MILL, (put) => {
      for (let k = 0; k < 17; k++) disc(put, k, 4.7 - k * .11, (i, j) => vary(k < 2 ? px('stone') : k % 6 === 5 ? px('tan') : mix(px('ivory'), px('paper'), .3), rand, i + j > 4 ? .04 : .06));
      for (let k = 0; k < 5; k++) disc(put, 17 + k, 4.1 - k * .95, () => vary(k ? mix(px('red'), px('clay'), .5) : px('bark'), rand, .08));
      box(put, [-1, 4, 0], [2, 1, 4], px('bark'));
      box(put, [4, -1, 7], [1, 2, 2], glow([255, 205, 96]));
      box(put, [0, 3, 10], [1, 1, 2], glow([255, 205, 96]));
      box(put, [0, 3, MILL_HUB], [1, 3, 1], px('bark'));
    }, GROUND);
    for (const [x, y] of [[-36, 12], [-27, 17]] as Point[]) volume.stand(x, y, (put) => haystack(put, rand, 2.3), GROUND);
  }
  if (variant === 1) {
    // Thatched, so nobody takes this barn for a red player's house.
    volume.stand(27, -9, (put) => house(put, rand, {
      wide: 9, deep: 8, tall: 5, wall: mix(px('wood'), px('tan'), .3), roof: shingles(px('bark'), px('wood')), ridge: 'i', chimney: true,
    }), GROUND);
    volume.stand(32, 13, (put) => haystack(put, rand, 2.6), GROUND);
  }
  if (variant === 2) {
    volume.stand(-26, 13, (put) => {
      box(put, [0, 0, 0], [1, 1, 8], px('bark'));
      box(put, [-2, 0, 5], [5, 1, 1], px('wood'));
      box(put, [0, 0, 4], [2, 1, 3], px('clay'));
      box(put, [0, 0, 7], [2, 1, 1], px('paper'));
      box(put, [-1, -1, 8], [4, 3, 1], px('amber'));
      box(put, [0, 0, 9], [2, 1, 1], px('amber'));
    }, GROUND);
    for (const [x, y] of [[-33, 7], [-18, 24], [30, 20]] as Point[]) volume.stand(x, y, (put) => haystack(put, rand, 2.5), GROUND);
    volume.stand(24, -26, (put) => oak(put, rand, 3.2, 'olive', 3), GROUND);
  }
  return volume;
}

// ---------- Clay hills ----------
function hill(variant: number, rand: Rand) {
  const mounds: [number, number, number, number][][] = [
    [[-27, -13, 21, 18], [15, -31, 19, 15], [37, 1, 12, 9]],
    [[27, -14, 21, 18], [-17, -30, 19, 15], [-38, 3, 12, 9]],
    [[-3, -34, 24, 15], [34, -8, 16, 15], [-34, -7, 16, 12]],
  ];
  const height = (x: number, y: number) => {
    let best = 0;
    for (const [cx, cy, radius, tall] of mounds[variant]!) {
      const d = Math.hypot(x - cx, (y - cy) * 1.15) + (noise(x / 7, y / 7, 90 + variant) - .5) * 9;
      best = Math.max(best, tall * step(radius, radius * .15, d));
    }
    // Quarried in steps.
    return Math.floor(Math.min(best, headroom(x, y)) / 3) * 3;
  };
  const bands = [px('red'), px('clay'), mix(px('clay'), px('coral'), .6), px('red'), mix(px('coral'), px('tan'), .6), px('clay')];
  const scrub = mix(px('grass'), px('amber'), .42);
  const volume = island({
    base: mix(px('clay'), px('tan'), .3), patch: mix(px('clay'), px('red'), .35), fleck: px('coral'), soil: bands,
    path: mix(px('coral'), px('paper'), .62),
    relief: (x, y) => height(x, y),
    top: (x, y, level) => {
      const dry = noise(x / 6, y / 6, 140 + variant);
      if (level > GROUND + 1) return dry > .56 ? scrub : mix(px('coral'), px('tan'), level > GROUND + 8 ? .65 : .3);
      return dry > .7 ? mix(scrub, px('clay'), .3) : null;
    },
  }, rand, 60 + variant * 9);
  const kiln: Point = ([[27, 17], [-27, 17], [-24, 20]] as Point[])[variant]!;
  volume.stand(...kiln, (put) => {
    for (let k = 0; k < 9; k++) disc(put, k, 5.2 * Math.cos(k / 9 * 1.2), () => vary(k % 2 ? mix(px('clay'), px('coral'), .5) : px('red'), rand, .07));
    box(put, [-1, -1, 7], [2, 2, 4], px('shadow'));
    box(put, [-1, 4, 0], [3, 2, 1], px('stone'));
    box(put, [-1, 3, 1], [2, 2, 3], glow([255, 138, 58]));
    box(put, [4, -1, 1], [1, 2, 2], glow([255, 138, 58]));
  }, GROUND);
  const stacks = ([[[-28, 16], [-17, 27], [10, 32]], [[28, 17], [16, 28], [-8, 32]], [[29, 17], [15, 29], [1, 33]]] as Point[][])[variant]!;
  stacks.forEach(([x, y], index) => volume.stand(x, y, (put) => {
    const tall = index === 0 ? 5 : index === 1 ? 3 : 2;
    box(put, [-3, -2, 0], [6, 4, 1], px('wood'));
    box(put, [-3, -2, 1], [6, 4, tall], (i, j, k) => (i + j + k * 2) % 3 === 0 ? px('red') : mix(px('clay'), px('coral'), k % 2 ? .75 : .45));
    box(put, [-3, -2, tall + 1], [3, 4, 1], (i, j) => (i + j) % 3 === 0 ? px('red') : px('coral'));
  }, GROUND));
  for (const [x, y] of scatter(rand, 11, 7, (a, b) => token(a, b) > 1.2 && clearOf(a, b, 8, 17) && height(a, b) < 1 && Math.hypot(a - kiln[0], b - kiln[1]) > 11
    && stacks.every(([c, d]) => Math.hypot(a - c, b - d) > 9))) {
    volume.stand(x, y, (put) => rand() < .4 ? rock(put, rand, 1.8, px('tan'), px('red'))
      : ball(put, [0, 0, 0], 1.8, (_i, _j, k) => k < 0 ? null : vary(mix(px('leaf'), px('lime'), rand() * .7), rand, .1)));
  }
  return volume;
}

// ---------- Mountains ----------
function mountain(variant: number, rand: Rand) {
  const peaks: [number, number, number, number][][] = [
    [[-24, -12, 25, 27], [12, -29, 24, 23], [34, -3, 18, 17], [-6, -32, 18, 15], [-39, 6, 11, 8]],
    [[25, -12, 25, 27], [-13, -29, 24, 23], [-35, -1, 18, 17], [8, -34, 16, 13], [39, 7, 10, 7]],
    [[1, -31, 27, 25], [-31, -9, 20, 21], [32, -8, 20, 22], [-15, -27, 16, 14], [18, -26, 16, 14]],
  ];
  const raw = (x: number, y: number) => {
    let best = 0;
    peaks[variant]!.forEach(([cx, cy, radius, tall], index) => {
      const dx = x - cx, dy = (y - cy) * 1.15;
      // Ribs run down from each summit.
      const ribs = Math.cos(Math.atan2(dy, dx) * 5 + index * 1.7) * .1 + (noise(x / 5, y / 5, 110 + variant) - .5) * .3;
      const d = Math.hypot(dx, dy) / radius;
      best = Math.max(best, tall * Math.max(0, 1 - d - ribs * Math.min(1, d * 3)) ** 1.12);
    });
    return best;
  };
  const height = (x: number, y: number) => Math.min(raw(x, y), headroom(x, y, 11));
  const volume = island({
    base: mix(px('slate'), px('stone'), .5), patch: mix(px('leaf'), px('stone'), .5), fleck: px('stone'), flecks: .1,
    soil: [px('stone'), px('slate'), mix(px('slate'), px('stone'), .5), px('slate'), mix(px('slate'), px('shadow'), .5)],
    path: mix(px('stone'), px('paper'), .55),
    relief: height,
    top: (x, y, level) => {
      const snow = GROUND + 11 + (noise(x / 4, y / 4, 5) - .5) * 10;
      if (level > snow) return mix(px('snow'), [250, 253, 255], .8);
      if (level > GROUND + 2) return mix(px('slate'), px('stone'), noise(x / 5, y / 5, 8) * .9);
      return noise(x / 6, y / 6, 150 + variant) > .78 ? mix(px('snow'), px('stone'), .15) : null;
    },
  }, rand, 80 + variant * 4);
  // Seams of ore and crystal in the rock faces.
  volume.columns((x, y, i, j) => {
    const top = volume.top(x, y);
    if (top < GROUND + 4 || top > GROUND + 15 || edgeDistance(x, y) < 7) return;
    if (noise(x / 3.4, y / 3.4, 33 + variant) > .83) volume.put(i, j, top - 1, glow(rand() < .5 ? [118, 206, 214] : [86, 160, 190]));
  });
  const mine: Point = ([[-23, 15], [23, 15], [-25, 16]] as Point[])[variant]!;
  volume.stand(...mine, (put) => {
    ball(put, [0, -2, 0], 6, (_i, _j, k) => k < 0 ? null : vary(mix(px('slate'), px('stone'), .45), rand, .14), .95);
    box(put, [-2, 1, 0], [4, 3, 5], px('ink'));
    box(put, [-3, 4, 0], [1, 1, 5], px('wood')); box(put, [2, 4, 0], [1, 1, 5], px('wood'));
    box(put, [-4, 4, 5], [8, 1, 1], px('tan'));
    box(put, [-1, 3, 3], [2, 1, 1], glow([255, 196, 92]));
    for (let rail = 4; rail < 12; rail++) { put(-1, rail, -1, px('bark')); put(1, rail, -1, px('bark')); if (rail % 2) put(0, rail, -1, px('wood')); }
    box(put, [-1, 7, 0], [3, 4, 2], px('wood'));
    box(put, [-1, 7, 2], [3, 4, 1], (i, j) => (i + j) % 2 ? glow([118, 206, 214]) : px('stone'));
  }, GROUND);
  for (const [x, y] of scatter(rand, 13, 7, (a, b) => token(a, b) > 1.2 && clearOf(a, b, 8, 17) && raw(a, b) < 1.5 && Math.hypot(a - mine[0], b - mine[1]) > 13)) {
    volume.stand(x, y, (put) => rand() < .55 ? rock(put, rand, 1.6 + rand()) : pine(put, rand, Math.min(9, Math.max(6, headroom(x, y))), 2.4));
  }
  return volume;
}

// ---------- Desert ----------
function desert(variant: number, rand: Rand) {
  const volume = island({
    base: mix(px('paper'), px('tan'), .3), patch: mix(px('paper'), px('gold'), .3), fleck: px('ivory'),
    soil: [px('tan'), mix(px('tan'), px('clay'), .4), px('paper'), px('amber'), px('tan')],
    path: mix(px('paper'), px('ivory'), .4),
    relief: (x, y) => (Math.sin((x * .8 + y * .55) / 7 + noise(x / 16, y / 16, 3 + variant) * 5) * .5 + .5) * 3.6,
    top: (x, y) => Math.sin((x * .8 + y * .55) / 2.3 + noise(x / 16, y / 16, 3) * 6) > .72 ? mix(px('tan'), px('paper'), .45) : null,
  }, rand, 100 + variant * 6);
  if (variant === 0) {
    volume.stand(-8, -23, (put) => {
      for (let level = 0; level < 9; level++) {
        const half = 9 - level;
        box(put, [-half, -half, level * 2], [half * 2 + 1, half * 2 + 1, 2], (i, j, k) => {
          const doorway = level < 2 && j === half * 2 && Math.abs(i - half) < 2;
          return doorway ? px('bark') : vary(k ? px('paper') : mix(px('tan'), px('amber'), .35), rand, .09);
        });
      }
      box(put, [0, 0, 18], [1, 1, 2], px('gold'));
    }, GROUND);
    for (const [x, y, tall] of [[29, -14, 6], [35, -4, 4], [22, -23, 8]] as const) volume.stand(x, y, (put) => {
      box(put, [-1, -1, 0], [3, 3, 1], px('tan'));
      box(put, [-1, -1, 1], [2, 2, tall], (_i, _j, k) => vary(k % 3 ? px('ivory') : px('paper'), rand, .08));
    }, GROUND);
    volume.stand(-29, 12, (put) => cactus(put, 9));
    volume.stand(27, 19, (put) => palm(put, rand, 11, [2, -1]));
  }
  if (variant === 1) {
    pool(volume, [24, 4], 14, 10, rand, mix(px('grass'), px('lime'), .5));
    volume.stand(35, -9, (put) => palm(put, rand, 13, [-2, 1]), GROUND);
    volume.stand(20, -13, (put) => palm(put, rand, 15, [2, 0]), GROUND);
    volume.stand(33, 16, (put) => palm(put, rand, 10, [1, 2]), GROUND);
    volume.stand(-26, -14, (put) => {
      for (let k = 0; k < 7; k++) box(put, [-6 + k, -4, k], [13 - 2 * k, 9, 1], (i, j) => vary(Math.floor(j / 2) % 2 ? px('ivory') : px('clay'), rand, .05));
      box(put, [-1, 4, 0], [3, 1, 4], px('bark'));
    }, GROUND);
    volume.stand(-17, 9, (put) => lantern(put, 4));
    volume.stand(-32, 15, (put) => cactus(put, 8));
  }
  if (variant === 2) {
    volume.stand(-14, -26, (put) => {
      for (let i = -9; i <= 9; i++) for (let k = 0; k < 15; k++) {
        const arch = Math.hypot(i / 4.6, k / 9) < 1;
        const mass = Math.hypot(i / 9.5, k / 15) < 1;
        if (mass && !arch) box(put, [i, -2, k], [1, 4 + (k < 4 ? 1 : 0), 1], () => vary([px('red'), px('clay'), px('coral'), px('clay')][k % 4]!, rand, .08));
      }
    }, GROUND);
    volume.stand(28, -16, (put) => rock(put, rand, 5.5, px('coral'), px('red')), GROUND);
    volume.stand(-31, 12, (put) => cactus(put, 11));
    volume.stand(31, 10, (put) => cactus(put, 8));
    volume.stand(21, 25, (put) => {
      box(put, [0, 0, 0], [4, 3, 2], px('ivory')); box(put, [0, 0, 2], [4, 3, 1], px('snow'));
      put(1, 2, 1, px('ink')); put(3, 2, 1, px('ink')); put(-1, 1, 2, px('paper')); put(-2, 1, 3, px('paper')); put(4, 1, 2, px('paper')); put(5, 1, 3, px('paper'));
    });
  }
  for (const [x, y] of scatter(rand, 7, 9, (a, b) => token(a, b) > 1.3 && clearOf(a, b, 9, 18))) {
    if (volume.top(x, y) < GROUND + 4) volume.stand(x, y, (put) => rock(put, rand, 1.3 + rand() * .7, px('paper'), px('tan')));
  }
  return volume;
}

const builders: Record<Terrain, (variant: number, rand: Rand) => Volume> = { forest, pasture, field, hill, mountain, desert };

export function buildTile(terrain: Terrain, variant: number): Volume {
  return builders[terrain](variant, random(TERRAINS.indexOf(terrain) * 101 + variant * 17 + 5));
}
