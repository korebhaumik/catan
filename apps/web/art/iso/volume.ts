// A small voxel canvas. World units match the board SVG: x runs right, y runs toward the
// viewer, z runs up, and one hex has radius 62. Voxel axes are turned 45 degrees, so every
// cube shows a left face, a right face and a top, as in a true isometric drawing.

export const HEX_RADIUS = 62;
export const HEX_HALF = Math.sqrt(3) * HEX_RADIUS / 2;
export const VOXEL = 1.5;
const DIAGONAL = Math.SQRT1_2;

export type Rgb = [number, number, number];
/** What a voxel is made of. `glow` shines at dusk; `tint` takes the owner's color in the game. */
export type Matter = 'solid' | 'glow' | 'tint';
const MATTER: Record<Matter, number> = { solid: 1, glow: 2, tint: 3 };

export type Paint = Rgb | { color: Rgb; matter: Matter };
type Put = (i: number, j: number, k: number, paint: Paint) => void;

export const hex = (value: string): Rgb => {
  const code = value.replace('#', '');
  return [0, 2, 4].map((at) => parseInt(code.slice(at, at + 2), 16)) as Rgb;
};
export const mix = (a: Rgb, b: Rgb, amount: number): Rgb =>
  a.map((channel, i) => channel + (b[i]! - channel) * amount) as Rgb;
export const glow = (color: Rgb): Paint => ({ color, matter: 'glow' });
export const tint = (shade = 1): Paint => ({ color: [200 * shade, 200 * shade, 200 * shade], matter: 'tint' });

/** Deterministic random numbers, so a rebuild gives the same pictures. */
export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in 0..1. */
export function noise(x: number, y: number, z = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const fx = ease(x - xi), fy = ease(y - yi), fz = ease(z - zi);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (dz: number) => lerp(
    lerp(hash(xi, yi, zi + dz), hash(xi + 1, yi, zi + dz), fx),
    lerp(hash(xi, yi + 1, zi + dz), hash(xi + 1, yi + 1, zi + dz), fx), fy);
  return lerp(plane(0), plane(1), fz);
}

/** Distance from a point to the nearest hex edge; negative outside. */
export const edgeDistance = (x: number, y: number) =>
  HEX_HALF - Math.max(Math.abs(x), Math.abs(x) / 2 + Math.abs(y) * Math.sqrt(3) / 2);

/** Distance from a point to the nearest hex corner. */
export function cornerDistance(x: number, y: number) {
  const ax = Math.abs(x), ay = Math.abs(y);
  return Math.min(Math.hypot(ax, ay - HEX_RADIUS), Math.hypot(ax - HEX_HALF, ay - HEX_RADIUS / 2));
}

export class Volume {
  readonly size: number;
  readonly nx: number;
  readonly nz: number;
  readonly matter: Uint8Array;
  readonly albedo: Uint8Array;

  constructor(halfWidth: number, height: number, size = VOXEL) {
    this.size = size;
    this.nx = 2 * Math.ceil(halfWidth / size);
    this.nz = Math.ceil(height / size);
    this.matter = new Uint8Array(this.nx * this.nx * this.nz);
    this.albedo = new Uint8Array(this.matter.length * 3);
  }

  index(i: number, j: number, k: number) {
    return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.nx || k >= this.nz ? -1 : (k * this.nx + j) * this.nx + i;
  }

  /** Voxel indices of the column under a world position. */
  column(x: number, y: number): [number, number] {
    const middle = this.nx / 2;
    return [Math.floor((x + y) * DIAGONAL / this.size + middle), Math.floor((y - x) * DIAGONAL / this.size + middle)];
  }

  /** World position of a column's centre. */
  place(i: number, j: number): [number, number] {
    const middle = this.nx / 2;
    const u = (i + .5 - middle) * this.size, v = (j + .5 - middle) * this.size;
    return [(u - v) * DIAGONAL, (u + v) * DIAGONAL];
  }

  put: Put = (i, j, k, paint) => {
    const at = this.index(Math.round(i), Math.round(j), Math.round(k));
    if (at < 0) return;
    const color = Array.isArray(paint) ? paint : paint.color;
    this.matter[at] = MATTER[Array.isArray(paint) ? 'solid' : paint.matter];
    for (let c = 0; c < 3; c++) this.albedo[at * 3 + c] = Math.max(0, Math.min(255, color[c]!));
  };

  clear(i: number, j: number, k: number) {
    const at = this.index(Math.round(i), Math.round(j), Math.round(k));
    if (at >= 0) this.matter[at] = 0;
  }

  filled(i: number, j: number, k: number) {
    const at = this.index(i, j, k);
    return at >= 0 && this.matter[at]! > 0;
  }

  /** First empty level above the ground at a world position. */
  top(x: number, y: number) {
    const [i, j] = this.column(x, y);
    for (let k = this.nz - 1; k >= 0; k--) if (this.filled(i, j, k)) return k + 1;
    return 0;
  }

  columns(visit: (x: number, y: number, i: number, j: number) => void) {
    for (let j = 0; j < this.nx; j++) for (let i = 0; i < this.nx; i++) visit(...this.place(i, j), i, j);
  }

  /** Draw an object standing at a world position. Offsets are in voxels: +i is down-right, +j down-left, +k up. */
  stand(x: number, y: number, draw: (put: Put) => void, base = this.top(x, y)) {
    const [i0, j0] = this.column(x, y);
    draw((i, j, k, paint) => this.put(i0 + i, j0 + j, base + k, paint));
  }
}
