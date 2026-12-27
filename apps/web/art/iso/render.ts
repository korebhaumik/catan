import { mix, type Rgb, type Volume } from './volume.ts';

// Orthographic isometric camera: 35.26 degrees above the horizon.
export const SIN = Math.sqrt(1 / 3);
export const COS = Math.sqrt(2 / 3);
const DIAGONAL = Math.SQRT1_2;

export interface Light {
  /** Direction toward the sun, in world axes. */
  sun: Rgb;
  sunColor: Rgb;
  /** Radius of the sun's disc. Larger values give softer shadows. */
  softness: number;
  zenith: Rgb;
  horizon: Rgb;
  /** Light coming back up from the sea around the tile. */
  below: Rgb;
  exposure: number;
  /** Strength of windows and lanterns. */
  glow: number;
}

export const DAY: Light = {
  sun: [-.78, .2, .92], sunColor: [2.55, 2.28, 1.82], softness: .035,
  zenith: [.5, .68, .92], horizon: [.86, .9, .9], below: [.1, .2, .21], exposure: .52, glow: .55,
};
export const EVENING: Light = {
  sun: [-.95, .1, .36], sunColor: [4.6, 2.05, 1.0], softness: .05,
  zenith: [.3, .29, .56], horizon: [.92, .5, .5], below: [.1, .09, .16], exposure: .5, glow: 7.5,
};

export interface Frame { left: number; top: number; width: number; height: number }
export interface Picture {
  frame: Frame; pixels: number;
  /** Size in pixels. */
  width: number; height: number;
  /** Straight-alpha sRGB, four floats per pixel in 0..255. Owner-colored voxels are left out. */
  rgba: Float32Array;
  /** Share of each pixel covered by owner-colored voxels, and how brightly they are lit. */
  tint: Float32Array;
  tintLight: Float32Array;
  /** Share of each pixel covered by voxels at or above `splitLevel`. */
  upper: Float32Array;
}

const toLinear = (value: number) => {
  const v = value / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
};
const LINEAR = Float32Array.from({ length: 256 }, (_, value) => toLinear(value));
const toSrgb = (value: number) => 255 * (value <= .0031308 ? value * 12.92 : 1.055 * Math.min(1, value) ** (1 / 2.4) - .055);
/** Keep palette colors as painted, and roll off only the brightest light. */
const shoulder = (value: number) => value < .72 ? value : .72 + (1 - Math.exp(-(value - .72) / .3)) * .3;

export function render(volume: Volume, light: Light, options: {
  frame: Frame; pixels: number; samples: number; bounces?: number;
  /** Where to draw soft shadows on an invisible ground plane at z = 0. */
  shadow?: (x: number, y: number) => boolean;
  splitLevel?: number;
}): Picture {
  const { nx, nz, matter, albedo, size } = volume;
  const { frame, pixels, samples, bounces = 3, splitLevel = Infinity } = options;
  const width = Math.round(frame.width * pixels), height = Math.round(frame.height * pixels);
  const middle = nx / 2;

  // Everything below works in voxel units on the turned axes.
  const turn = ([x, y, z]: Rgb): Rgb => [(x + y) * DIAGONAL, (y - x) * DIAGONAL, z];
  const norm = ([x, y, z]: Rgb): Rgb => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
  const sun = norm(turn(light.sun));
  const view = norm(turn([0, -COS, -SIN]));

  let hitAt = -1, hitAxis = 0, hitDistance = 0;
  /** Walk a ray through the grid. Sets the hit voxel and the axis of the face it entered. */
  function trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): boolean {
    // Clip to the grid's bounding box first.
    let near = 0, far = Infinity, axis = 2;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, limit = a === 2 ? nz : nx;
      if (Math.abs(d) < 1e-9) { if (o < 0 || o >= limit) return false; continue; }
      let t0 = -o / d, t1 = (limit - o) / d;
      if (t0 > t1) [t0, t1] = [t1, t0];
      if (t0 > near) { near = t0; axis = a; }
      if (t1 < far) far = t1;
    }
    if (near >= far) return false;
    const px = ox + dx * (near + 1e-6), py = oy + dy * (near + 1e-6), pz = oz + dz * (near + 1e-6);
    let i = Math.min(nx - 1, Math.max(0, Math.floor(px)));
    let j = Math.min(nx - 1, Math.max(0, Math.floor(py)));
    let k = Math.min(nz - 1, Math.max(0, Math.floor(pz)));
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const di = Math.abs(1 / (dx || 1e-12)), dj = Math.abs(1 / (dy || 1e-12)), dk = Math.abs(1 / (dz || 1e-12));
    let ti = near + (dx > 0 ? i + 1 - px : px - i) * di;
    let tj = near + (dy > 0 ? j + 1 - py : py - j) * dj;
    let tk = near + (dz > 0 ? k + 1 - pz : pz - k) * dk;
    let t = near;
    for (;;) {
      const at = (k * nx + j) * nx + i;
      if (matter[at]) { hitAt = at; hitAxis = axis; hitDistance = t; return true; }
      if (ti < tj && ti < tk) { t = ti; ti += di; i += si; axis = 0; if (i < 0 || i >= nx) return false; }
      else if (tj < tk) { t = tj; tj += dj; j += sj; axis = 1; if (j < 0 || j >= nx) return false; }
      else { t = tk; tk += dk; k += sk; axis = 2; if (k < 0 || k >= nz) return false; }
    }
  }

  let seed = 1;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const dir: Rgb = [0, 0, 0];
  function hemisphere(axis: number, sign: number) {
    const r = Math.sqrt(rand()), phi = 2 * Math.PI * rand();
    const a = r * Math.cos(phi), b = r * Math.sin(phi), c = Math.sqrt(Math.max(0, 1 - r * r)) * sign;
    if (axis === 0) { dir[0] = c; dir[1] = a; dir[2] = b; }
    else if (axis === 1) { dir[1] = c; dir[0] = a; dir[2] = b; }
    else { dir[2] = c; dir[0] = a; dir[1] = b; }
  }

  function sunlight(ox: number, oy: number, oz: number, axis: number, sign: number) {
    const dx = sun[0] + (rand() - .5) * 2 * light.softness;
    const dy = sun[1] + (rand() - .5) * 2 * light.softness;
    const dz = sun[2] + (rand() - .5) * 2 * light.softness;
    const facing = (axis === 0 ? dx : axis === 1 ? dy : dz) * sign;
    return facing > 0 && !trace(ox, oy, oz, dx, dy, dz) ? facing : 0;
  }

  const LIFT = 1e-3;
  /** Light arriving at one voxel face, averaged over many random paths. */
  function arriving(at: number, axis: number, sign: number, count: number): Rgb {
    const i = at % nx, j = Math.floor(at / nx) % nx, k = Math.floor(at / (nx * nx));
    const total: Rgb = [0, 0, 0];
    for (let s = 0; s < count; s++) {
      let ox = axis === 0 ? i + (sign > 0 ? 1 + LIFT : -LIFT) : i + rand();
      let oy = axis === 1 ? j + (sign > 0 ? 1 + LIFT : -LIFT) : j + rand();
      let oz = axis === 2 ? k + (sign > 0 ? 1 + LIFT : -LIFT) : k + rand();
      let a = axis, sg = sign, r = 1, g = 1, b = 1;
      for (let bounce = 0; ; bounce++) {
        const direct = sunlight(ox, oy, oz, a, sg);
        total[0] += r * direct * light.sunColor[0];
        total[1] += g * direct * light.sunColor[1];
        total[2] += b * direct * light.sunColor[2];
        if (bounce >= bounces) break;
        hemisphere(a, sg);
        const [dx, dy, dz] = dir;
        if (!trace(ox, oy, oz, dx, dy, dz)) {
          const sky = dz <= 0 ? light.below : mix(light.horizon, light.zenith, Math.sqrt(dz));
          total[0] += r * sky[0]; total[1] += g * sky[1]; total[2] += b * sky[2];
          break;
        }
        const hit = hitAt;
        const red = LINEAR[albedo[hit * 3]!]!, green = LINEAR[albedo[hit * 3 + 1]!]!, blue = LINEAR[albedo[hit * 3 + 2]!]!;
        if (matter[hit] === 2) {
          total[0] += r * red * light.glow; total[1] += g * green * light.glow; total[2] += b * blue * light.glow;
        }
        r *= red; g *= green; b *= blue;
        ox += dx * hitDistance; oy += dy * hitDistance; oz += dz * hitDistance;
        a = hitAxis; sg = dir[a]! > 0 ? -1 : 1;
        if (a === 0) ox += sg * LIFT; else if (a === 1) oy += sg * LIFT; else oz += sg * LIFT;
      }
    }
    return [total[0] / count, total[1] / count, total[2] / count];
  }

  // Each visible face gets one flat color, which keeps the picture crisp and free of grain.
  const faces = new Map<number, Rgb>();
  function shade(at: number, axis: number): Rgb {
    const key = at * 3 + axis;
    const known = faces.get(key);
    if (known) return known;
    seed = (key * 7919 + 13) >>> 0;
    const e = arriving(at, axis, view[axis]! > 0 ? -1 : 1, samples);
    const kind = matter[at];
    const color = [0, 1, 2].map((c) => {
      const base = LINEAR[albedo[at * 3 + c]!]!;
      const lit = base * e[c]! * light.exposure + (kind === 2 ? base * Math.min(1.5, light.glow * .32) : 0);
      return toSrgb(shoulder(lit));
    }) as Rgb;
    faces.set(key, color);
    return color;
  }

  const open = shadowLevel();
  function shadowLevel() {
    const top = Math.max(.001, light.sunColor[1] * sun[2] + (light.zenith[1] + light.horizon[1]) / 2);
    return top;
  }
  const catcher = new Map<number, number>();
  /** How dark the invisible ground is at a point, from 0 to 1. */
  function shadowAt(u: number, v: number) {
    const cell = 2;
    const cu = Math.floor(u * cell), cv = Math.floor(v * cell), key = (cu + 4096) * 8192 + cv + 4096;
    const known = catcher.get(key);
    if (known !== undefined) return known;
    seed = (key * 31 + 7) >>> 0;
    let sum = 0;
    const count = Math.min(96, samples);
    for (let s = 0; s < count; s++) {
      const x = (cu + rand()) / cell, y = (cv + rand()) / cell;
      sum += sunlight(x, y, LIFT, 2, 1) * light.sunColor[1];
      hemisphere(2, 1);
      if (!trace(x, y, LIFT, dir[0], dir[1], dir[2])) sum += (light.zenith[1] + light.horizon[1]) / 2;
    }
    const dark = Math.max(0, 1 - sum / count / open);
    catcher.set(key, dark < .04 ? 0 : dark);
    return dark < .04 ? 0 : dark;
  }

  const rgba = new Float32Array(width * height * 4);
  const tint = new Float32Array(width * height);
  const tintLight = new Float32Array(width * height);
  const upper = new Float32Array(width * height);
  const GRID = 3;
  const back = 400;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let r = 0, g = 0, b = 0, alpha = 0, tinted = 0, lit = 0, high = 0;
      for (let sy = 0; sy < GRID; sy++) for (let sx = 0; sx < GRID; sx++) {
        const x = frame.left + (px + (sx + .5) / GRID) / pixels;
        const y = frame.top + (py + (sy + .5) / GRID) / pixels;
        // The point on the ground plane that lands on this pixel, then back toward the camera.
        const [gu, gv] = turn([x, y / SIN, 0]);
        const ox = gu / size + middle, oy = gv / size + middle;
        if (trace(ox - view[0] * back, oy - view[1] * back, -view[2] * back, view[0], view[1], view[2])) {
          const at = hitAt, axis = hitAxis;
          const color = shade(at, axis);
          if (matter[at] === 3) { tinted++; lit += color[1]; }
          else { r += color[0]; g += color[1]; b += color[2]; alpha += 1; }
          if (Math.floor(at / (nx * nx)) >= splitLevel) high++;
        } else if (options.shadow?.(x, y / SIN)) {
          const dark = shadowAt(ox, oy) * .82;
          r += 18 * dark; g += 22 * dark; b += 34 * dark; alpha += dark;
        }
      }
      const at = py * width + px;
      if (alpha > 0) { rgba[at * 4] = r / alpha; rgba[at * 4 + 1] = g / alpha; rgba[at * 4 + 2] = b / alpha; }
      rgba[at * 4 + 3] = 255 * alpha / GRID ** 2;
      tint[at] = tinted / GRID ** 2;
      tintLight[at] = tinted ? lit / tinted : 0;
      upper[at] = high / GRID ** 2;
    }
  }
  return { frame, pixels, width, height, rgba, tint, tintLight, upper };
}
