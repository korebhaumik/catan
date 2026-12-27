import { px } from './palette.ts';
import { glow, mix, tint, type Paint, type Rgb, type Volume } from './volume.ts';

type Put = Parameters<Parameters<Volume['stand']>[2]>[0];
type Rand = () => number;

/** Small brightness changes between neighboring cubes, like hand-placed pixels. */
export const vary = (color: Rgb, rand: Rand, amount = .08): Rgb => {
  const shift = (rand() - .5) * 2 * amount;
  return shift > 0 ? mix(color, [255, 246, 214], shift) : mix(color, [22, 30, 44], -shift);
};

export function box(put: Put, [i0, j0, k0]: Rgb, [di, dj, dk]: Rgb, paint: Paint | ((i: number, j: number, k: number) => Paint | null)) {
  for (let k = 0; k < dk; k++) for (let j = 0; j < dj; j++) for (let i = 0; i < di; i++) {
    const color = typeof paint === 'function' ? paint(i, j, k) : paint;
    if (color) put(i0 + i, j0 + j, k0 + k, color);
  }
}

export function ball(put: Put, [ci, cj, ck]: Rgb, radius: number, paint: (i: number, j: number, k: number) => Paint | null, squash = 1) {
  const reach = Math.ceil(radius);
  for (let k = -reach; k <= reach; k++) for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    if (i * i + j * j + (k / squash) ** 2 > radius * radius) continue;
    const color = paint(i, j, k);
    if (color) put(ci + i, cj + j, ck + k, color);
  }
}

export function disc(put: Put, k: number, radius: number, paint: Paint | ((i: number, j: number) => Paint | null), ci = 0, cj = 0) {
  const reach = Math.ceil(radius);
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    if (i * i + j * j > radius * radius) continue;
    const color = typeof paint === 'function' ? paint(i, j) : paint;
    if (color) put(ci + i, cj + j, k, color);
  }
}

const PINES: [Rgb, Rgb, Rgb][] = [
  [px('pine'), px('forest'), px('leaf')],
  [mix(px('pine'), px('forest'), .5), mix(px('forest'), px('leaf'), .5), px('grass')],
  [px('pine'), mix(px('forest'), px('surf'), .4), mix(px('leaf'), px('foam'), .35)],
];

export function pine(put: Put, rand: Rand, levels: number, radius: number) {
  const [dark, middle, light] = PINES[Math.floor(rand() * PINES.length)]!;
  const trunk = 2, tiers = Math.max(3, Math.round(levels / 4));
  box(put, [0, 0, 0], [1, 1, trunk + 1], px('bark'));
  for (let k = trunk; k < levels; k++) {
    const t = (k - trunk) / (levels - trunk);
    const tier = 1 - (t * tiers) % 1;
    const reach = radius * (1 - t) * (.72 + .42 * tier) + .25;
    disc(put, k, reach, (i, j) => {
      const rim = Math.hypot(i, j) / Math.max(1, reach);
      const base = tier > .72 ? mix(dark, middle, .35 + rim * .5) : mix(middle, light, Math.min(1, t * .6 + rim * .45));
      return vary(base, rand, .1);
    });
  }
  put(0, 0, levels, light);
}

const LEAVES: Record<'green' | 'olive' | 'amber', [Rgb, Rgb, Rgb]> = {
  green: [px('forest'), px('leaf'), px('grass')],
  olive: [px('leaf'), px('grass'), px('lime')],
  amber: [mix(px('red'), px('amber'), .5), px('amber'), px('gold')],
};

export function oak(put: Put, rand: Rand, radius: number, kind: keyof typeof LEAVES = 'green', trunk = 3) {
  const [dark, middle, light] = LEAVES[kind];
  box(put, [0, 0, 0], [1, 1, trunk + 2], px('bark'));
  const crown = (ci: number, cj: number, ck: number, r: number) => ball(put, [ci, cj, ck], r, (i, j, k) => {
    if (i * i + j * j + k * k > (r - .8) ** 2 && rand() < .12) return null;
    const lift = (k + r) / (2 * r);
    return vary(lift < .4 ? mix(dark, middle, lift * 2) : mix(middle, light, (lift - .4) * 1.5), rand, .1);
  }, .9);
  crown(0, 0, trunk + Math.round(radius), radius);
  crown(Math.round(radius * .7), -1, trunk + Math.round(radius * .8), radius * .66);
  crown(-1, Math.round(radius * .7), trunk + Math.round(radius * .7), radius * .62);
}

export function palm(put: Put, rand: Rand, levels: number, lean: [number, number]) {
  let i = 0, j = 0;
  for (let k = 0; k < levels; k++) {
    i = Math.round(lean[0] * (k / levels) ** 2);
    j = Math.round(lean[1] * (k / levels) ** 2);
    put(i, j, k, k % 2 ? px('wood') : mix(px('wood'), px('tan'), .5));
  }
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.75, .75], [-.75, .75], [.75, -.75], [-.75, -.75]] as const) {
    for (let step = 0; step < 5; step++) {
      const drop = step < 2 ? 0 : step < 4 ? -1 : -2;
      put(i + di * step, j + dj * step, levels + drop, vary(step > 3 ? px('lime') : mix(px('leaf'), px('grass'), step / 4), rand));
    }
  }
  put(i + 1, j + 1, levels - 1, px('clay'));
  put(i, j + 1, levels - 1, px('bark'));
}

export function cactus(put: Put, levels: number) {
  const skin = (k: number) => k % 2 ? px('leaf') : mix(px('leaf'), px('grass'), .6);
  for (let k = 0; k < levels; k++) box(put, [0, 0, k], [2, 2, 1], skin(k));
  box(put, [-2, 0, Math.round(levels * .4)], [2, 1, 1], px('leaf'));
  box(put, [-3, 0, Math.round(levels * .4)], [1, 1, Math.round(levels * .35)], skin(1));
  box(put, [2, 1, Math.round(levels * .55)], [2, 1, 1], px('leaf'));
  box(put, [3, 1, Math.round(levels * .55)], [1, 1, Math.round(levels * .35)], skin(1));
  put(0, 1, levels, px('coral'));
}

export function rock(put: Put, rand: Rand, radius: number, light: Rgb = px('stone'), dark: Rgb = px('slate')) {
  ball(put, [0, 0, 0], radius, (i, j, k) => k < 0 ? null : vary(mix(dark, light, .3 + k / radius * .7), rand, .1), .8);
}

export function sheep(put: Put, rand: Rand, turned: boolean) {
  const at = (a: number, b: number, k: number, paint: Paint) => turned ? put(b, a, k, paint) : put(a, b, k, paint);
  const wool = () => vary(mix(px('snow'), px('ivory'), .6), rand, .05);
  for (const [a, b] of [[0, 0], [3, 0], [0, 2], [3, 2]] as const) at(a, b, 0, px('shadow'));
  for (let k = 1; k < 4; k++) for (let b = 0; b < 3; b++) for (let a = 0; a < 5; a++) {
    if (k === 3 && (a === 0 || a === 4)) continue;
    at(a, b, k, wool());
  }
  at(5, 1, 2, px('shadow')); at(5, 1, 3, px('shadow')); at(4, 1, 3, wool()); at(4, 1, 4, wool());
}

export function fence(volume: Volume, from: [number, number], to: [number, number]) {
  const steps = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / volume.size);
  for (let step = 0; step <= steps; step++) {
    const x = from[0] + (to[0] - from[0]) * step / steps, y = from[1] + (to[1] - from[1]) * step / steps;
    const [i, j] = volume.column(x, y), base = volume.top(x, y);
    if (step % 5 === 0) for (let k = 0; k < 4; k++) volume.put(i, j, base + k, px('wood'));
    else volume.put(i, j, base + 2, px('tan'));
  }
}

export function haystack(put: Put, rand: Rand, radius: number) {
  for (let k = 0; k < radius + 2; k++) {
    disc(put, k, radius * Math.cos(k / (radius + 2) * 1.35), () => vary(mix(px('amber'), px('gold'), .35 + k / radius * .4), rand, .14));
  }
  put(0, 0, Math.round(radius) + 2, px('wood'));
}

export function lantern(put: Put, levels = 4) {
  box(put, [0, 0, 0], [1, 1, levels], px('bark'));
  put(0, 0, levels, glow([255, 206, 104]));
  put(0, 0, levels + 1, px('shadow'));
}

export interface House {
  /** Footprint and wall height in voxels. */
  wide: number; deep: number; tall: number;
  wall: Rgb; roof: (rand: Rand, row: number, along: number) => Paint;
  /** Direction the roof ridge runs. */
  ridge?: 'i' | 'j';
  timber?: Rgb; chimney?: boolean; door?: 'left' | 'right'; windows?: boolean;
}

const WINDOW = glow([255, 205, 96]);

/** A gabled house. Its two walls that face the viewer carry the door and windows. */
export function house(put: Put, rand: Rand, spec: House) {
  const { wide, deep, tall, wall, roof, timber = px('bark') } = spec;
  const i0 = -Math.floor(wide / 2), j0 = -Math.floor(deep / 2);
  const ridgeI = (spec.ridge ?? 'i') === 'i';
  box(put, [i0, j0, 0], [wide, deep, tall], (i, j, k) => {
    const corner = (i === 0 || i === wide - 1) && (j === 0 || j === deep - 1);
    if (k === 0) return vary(px('stone'), rand, .1);
    return corner || k === tall - 1 ? timber : vary(wall, rand, .05);
  });
  const span = ridgeI ? deep : wide, length = ridgeI ? wide : deep;
  const layers = Math.ceil(span / 2) + 1;
  for (let row = 0; row < layers; row++) {
    for (let along = -1; along <= length; along++) for (let across = -1 + row; across <= span - row; across++) {
      const rim = across === -1 + row || across === span - row || row === layers - 1;
      const gable = along === 0 || along === length - 1;
      if (!rim && !gable) continue;
      if (!rim && (along < 0 || along > length - 1)) continue;
      const paint = rim ? roof(rand, row, along) : vary(wall, rand, .05);
      if (ridgeI) put(i0 + along, j0 + across, tall + row, paint);
      else put(i0 + across, j0 + along, tall + row, paint);
    }
  }
  const right = i0 + wide - 1, left = j0 + deep - 1;
  const door = spec.door ?? 'left';
  const middleI = i0 + Math.floor(wide / 2), middleJ = j0 + Math.floor(deep / 2);
  const doorTall = Math.min(4, tall - 1);
  if (door === 'left') box(put, [middleI - 1, left, 0], [2, 1, doorTall], px('bark'));
  else box(put, [right, middleJ - 1, 0], [1, 2, doorTall], px('bark'));
  if (spec.windows !== false) {
    const sill = Math.max(1, Math.floor(tall / 2) - 1);
    if (door === 'left') {
      if (wide > 5) { box(put, [i0 + 1, left, sill], [1, 1, 2], WINDOW); box(put, [right - 1, left, sill], [1, 1, 2], WINDOW); }
      box(put, [right, middleJ - 1, sill], [1, 2, 2], WINDOW);
    } else {
      if (deep > 5) { box(put, [right, j0 + 1, sill], [1, 1, 2], WINDOW); box(put, [right, left - 1, sill], [1, 1, 2], WINDOW); }
      box(put, [middleI - 1, left, sill], [2, 1, 2], WINDOW);
    }
  }
  if (spec.chimney) {
    const ci = i0 + 1, cj = j0 + 1;
    box(put, [ci, cj, tall], [2, 2, layers + 1], () => vary(px('stone'), rand, .12));
    box(put, [ci, cj, tall + layers + 1], [2, 2, 1], px('shadow'));
  }
}

export const shingles = (dark: Rgb, light: Rgb) => (rand: Rand, row: number, along: number): Paint =>
  vary((row + along) % 3 ? light : mix(dark, light, .45), rand, .07);

/** Roofs and cloth that take the owner's color in the game. */
export const ownerShingles = (rand: Rand, row: number, along: number): Paint =>
  tint(((row + along) % 3 ? 1 : .84) + (rand() - .5) * .08);
