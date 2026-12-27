// Renders the isometric board art. Run from the repository root:
//   pnpm art:iso            every picture (about a minute)
//   pnpm art:iso city tile  only pictures whose name contains one of the words
// Pictures and their placement go to src/lib/sprites/iso, and a set twice as detailed for zooming in to its `sharp` folder. Do not edit that folder by hand.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { DOCK, ROADS, SAIL_FRAMES, city, cloud, harbor, joint, road, robber, sails, settlement, ship } from './pieces.ts';
import { encodePng } from './png.ts';
import { COS, DAY, EVENING, SIN, render, type Frame, type Picture } from './render.ts';
import { GROUND, LAND, TERRAINS, buildTile } from './tiles.ts';
import { HEX_HALF, HEX_RADIUS, type Volume } from './volume.ts';

const OUT = new URL('../../src/lib/sprites/iso/', import.meta.url);
const LIGHTS = { day: DAY, evening: EVENING };
type Time = keyof typeof LIGHTS;

/** Placement in board units, measured from the point the art stands on. `tint` is the area in the owner's color, `rim` a band around a building or road. */
export interface Placed extends Frame { tint?: string; rim?: string }
interface Job { name: string; time: Time }
/** Where each picture was cut from its render. */
type Areas = Record<string, ReturnType<typeof crop>>;
interface Output { files: { name: string; png: Uint8Array }[]; frames: Record<string, Placed>; areas: Areas }

const PIXELS = 3;
/** How much finer the detailed set is. */
const SHARP = 2;
/** Width in pixels of the light band that sets buildings and roads off from the land. */
const RIM = 3;
// Lower this for a quick, slightly uneven draft: ISO_SAMPLES=40 pnpm art:iso city
const SAMPLES = Number(process.env.ISO_SAMPLES ?? 220);
const always = () => true;

/** Cut away empty margins, keeping whole pixels. */
function crop(picture: Picture, used: (at: number) => boolean) {
  let x0 = picture.width, y0 = picture.height, x1 = 0, y1 = 0;
  for (let y = 0; y < picture.height; y++) for (let x = 0; x < picture.width; x++) {
    if (!used(y * picture.width + x)) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
  }
  const { frame, pixels } = picture;
  return {
    x0, y0, width: x1 - x0, height: y1 - y0,
    frame: { left: frame.left + x0 / pixels, top: frame.top + y0 / pixels, width: (x1 - x0) / pixels, height: (y1 - y0) / pixels },
  };
}

/** The same cut on a finer render, so both sets share one placement. */
const finer = (area: ReturnType<typeof crop>) =>
  ({ ...area, x0: area.x0 * SHARP, y0: area.y0 * SHARP, width: area.width * SHARP, height: area.height * SHARP });

function cut(source: ArrayLike<number>, width: number, area: ReturnType<typeof crop>, keep: (at: number) => boolean = always) {
  const out = new Float32Array(area.width * area.height * 4);
  for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
    const from = (y + area.y0) * width + x + area.x0;
    if (x + area.x0 < width && from * 4 < source.length && keep(from)) for (let c = 0; c < 4; c++) out[(y * area.width + x) * 4 + c] = source[from * 4 + c]!;
  }
  return out;
}

/** An area as pixel runs, merged down columns where rows repeat. It may reach `margin` pixels past the picture. */
function runsOf(area: { width: number; height: number }, solid: (x: number, y: number) => boolean, margin = 0) {
  const open = new Map<string, { x: number; width: number; y: number }>();
  const parts: string[] = [];
  const right = area.width + margin, bottom = area.height + margin;
  for (let y = -margin; y <= bottom; y++) {
    const runs = new Set<string>();
    for (let x = -margin; y < bottom && x < right;) {
      if (!solid(x, y)) { x++; continue; }
      let end = x;
      while (end < right && solid(end, y)) end++;
      runs.add(`${x},${end - x}`);
      x = end;
    }
    for (const [key, run] of open) if (!runs.has(key)) { parts.push(`M${run.x} ${run.y}h${run.width}v${y - run.y}h-${run.width}z`); open.delete(key); }
    for (const key of runs) if (!open.has(key)) { const [x, width] = key.split(',').map(Number) as [number, number]; open.set(key, { x, width, y }); }
  }
  return parts.join('');
}

/** The band just outside a building's walls and roof, or a road's curbs. Ground and shadows do not count. */
function rimOf(picture: Picture, area: ReturnType<typeof crop>) {
  const body = (x: number, y: number) => {
    const px = x + area.x0, py = y + area.y0;
    return px >= 0 && py >= 0 && px < picture.width && py < picture.height && picture.upper[py * picture.width + px]! >= .5;
  };
  const near: [number, number][] = [];
  for (let dy = -RIM; dy <= RIM; dy++) for (let dx = -RIM; dx <= RIM; dx++) if (Math.hypot(dx, dy) <= RIM + .3) near.push([dx, dy]);
  return runsOf(area, (x, y) => !body(x, y) && near.some(([dx, dy]) => body(x + dx, y + dy)), RIM);
}

function tile(name: string, time: Time, pixels: number, areas?: Areas): Output {
  const [, terrain, variant] = name.split('-');
  const volume = buildTile(TERRAINS.find((each) => each === terrain)!, Number(variant));
  const bottom = HEX_RADIUS * SIN + LAND * COS + 1;
  const top = -HEX_RADIUS * SIN - 26;
  const picture = render(volume, LIGHTS[time], {
    frame: { left: -HEX_HALF - 2, top: top + LAND * COS, width: HEX_HALF * 2 + 4, height: bottom - top },
    pixels, samples: SAMPLES, splitLevel: GROUND,
  });
  // The model starts at sea level, but tiles are placed by their ground.
  const shift = LAND * COS;
  const lower = (frame: Frame): Frame => ({ ...frame, top: frame.top + shift });
  const whole = areas ? finer(areas[name]!) : crop(picture, (at) => picture.rgba[at * 4 + 3]! > 8);
  // Scenery that rises over the far edges is drawn again in front of the roads behind it.
  const over = (at: number) => {
    const x = picture.frame.left + (at % picture.width + .5) / pixels;
    const y = lower(picture.frame).top + (Math.floor(at / picture.width) + .5) / pixels;
    return picture.upper[at]! >= .5 && y < -(HEX_RADIUS - Math.abs(x) / Math.sqrt(3)) * SIN + 6;
  };
  const crownName = `${name}-crown`;
  const crown = areas ? areas[crownName] && finer(areas[crownName]) : crop(picture, over);
  const out: Output = {
    files: [{ name: `${name}-${time}`, png: encodePng(cut(picture.rgba, picture.width, whole), whole.width, whole.height) }],
    frames: { [name]: lower(whole.frame) },
    areas: { [name]: whole },
  };
  if (crown && crown.width > 0) {
    out.files.push({ name: `${crownName}-${time}`, png: encodePng(cut(picture.rgba, picture.width, crown, over), crown.width, crown.height) });
    out.frames[crownName] = lower(crown.frame);
    out.areas[crownName] = crown;
  }
  return out;
}

const pieces: Record<string, () => { volume: Volume; frame?: Frame; shadow?: ((x: number, y: number) => boolean) | false; /** Level where the outlined shape starts. */ rim?: number }> = {
  settlement: () => ({ volume: settlement(), rim: 1 }),
  city: () => ({ volume: city(), rim: 1 }),
  robber: () => ({ volume: robber(), rim: 0 }),
  joint: () => ({ volume: joint(), rim: 0 }),
  'ship-left': () => ({ volume: ship(false, false) }),
  'ship-right': () => ({ volume: ship(true, false) }),
  'ship-left-owned': () => ({ volume: ship(false, true) }),
  'ship-right-owned': () => ({ volume: ship(true, true) }),
  ...Object.fromEntries([0, 1, 2].map((kind) => [`cloud-${kind}`, () => ({ volume: cloud(kind), shadow: false as const })])),
  ...Object.fromEntries((Object.keys(ROADS) as (keyof typeof ROADS)[]).map((way) => [`road-${way}`, () => ({ volume: road(way), rim: 0 })])),
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((side) => [`harbor-${side}`, () => {
    const angle = side * Math.PI / 3;
    // Shadows fall on the sea only, not on the island.
    return { volume: harbor(side, LAND), shadow: (x: number, y: number) => x * Math.cos(angle) + y * Math.sin(angle) > 7 - DOCK };
  }])),
};

function piece(name: string, time: Time, pixels: number, areas?: Areas): Output {
  const spec = pieces[name]!();
  const picture = render(spec.volume, LIGHTS[time], {
    frame: spec.frame ?? { left: -80, top: -80, width: 160, height: 120 },
    pixels, samples: SAMPLES, shadow: spec.shadow === false ? undefined : spec.shadow ?? always,
    // Buildings stand on one layer of ground, which stays outside their rim.
    ...(spec.rim === undefined ? {} : { splitLevel: spec.rim }),
  });
  const { rgba, tint, tintLight } = picture;
  // Owner-colored pixels become light and shade over a flat shape, so any player color fits.
  const full = time === 'day' ? 232 : 204;
  for (let at = 0; at < tint.length; at++) {
    if (tint[at]! < .5) continue;
    const lit = tintLight[at]! / full;
    const [color, alpha] = lit < 1 ? [[16, 12, 30], (1 - lit) * .98] : [[255, 244, 214], Math.min(.3, (lit - 1) * 1.4)];
    for (let c = 0; c < 3; c++) rgba[at * 4 + c] = color[c]!;
    rgba[at * 4 + 3] = 255 * Math.min(.86, alpha);
  }
  const area = areas ? finer(areas[name]!) : crop(picture, (at) => rgba[at * 4 + 3]! > 8 || tint[at]! >= .5);
  const owned = runsOf(area, (x, y) => x + area.x0 < picture.width && tint[(y + area.y0) * picture.width + x + area.x0]! >= .5);
  return {
    files: [{ name: `${name}-${time}`, png: encodePng(cut(rgba, picture.width, area), area.width, area.height) }],
    frames: { [name]: { ...area.frame, ...(owned ? { tint: owned } : {}), ...(spec.rim === undefined || areas ? {} : { rim: rimOf(picture, area) }) } },
    areas: { [name]: area },
  };
}

function millSails(name: string, time: Time, pixels: number): Output {
  const size = 48, width = size * pixels;
  const strip = new Float32Array(width * SAIL_FRAMES * width * 4);
  for (let index = 0; index < SAIL_FRAMES; index++) {
    const picture = render(sails(index), LIGHTS[time], {
      // The axle is 24 units up, so center the picture on it.
      frame: { left: -size / 2, top: -size / 2 - 24 * COS, width: size, height: size }, pixels, samples: SAMPLES,
    });
    for (let y = 0; y < width; y++) strip.set(picture.rgba.subarray(y * width * 4, (y + 1) * width * 4), (y * width * SAIL_FRAMES + index * width) * 4);
  }
  return {
    files: [{ name: `${name}-${time}`, png: encodePng(strip, width * SAIL_FRAMES, width) }],
    frames: { [name]: { left: -size / 2, top: -size / 2, width: size * SAIL_FRAMES, height: size } },
    areas: {},
  };
}

const names = [
  ...TERRAINS.flatMap((terrain) => [0, 1, 2].map((variant) => `tile-${terrain}-${variant}`)),
  ...Object.keys(pieces), 'sails',
];

function draw({ name, time }: Job, pixels: number, areas?: Areas): Output {
  if (name === 'sails') return millSails(name, time, pixels);
  return name.startsWith('tile-') ? tile(name, time, pixels, areas) : piece(name, time, pixels, areas);
}

function run(job: Job) {
  const normal = draw(job, PIXELS);
  return { normal, sharp: draw(job, PIXELS * SHARP, normal.areas) };
}

const round = (frame: Placed): Placed => ({
  ...frame, ...Object.fromEntries((['left', 'top', 'width', 'height'] as const).map((key) => [key, Number(frame[key].toFixed(3))])),
});

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(run(job)));
} else {
  const wanted = process.argv.slice(2);
  const jobs = names.filter((name) => !wanted.length || wanted.some((word) => name.includes(word)))
    .flatMap((name) => (Object.keys(LIGHTS) as Time[]).map((time): Job => ({ name, time })));
  const fine = new URL('sharp/', OUT);
  mkdirSync(fine, { recursive: true });
  if (!wanted.length) for (const folder of [OUT, fine]) for (const file of readdirSync(folder)) if (file.endsWith('.png')) rmSync(new URL(file, folder));
  const index = new URL('frames.json', OUT);
  const tintIndex = new URL('tints.json', fine);
  let frames: Record<string, Placed> = {}, tints: Record<string, string> = {};
  if (wanted.length) try {
    frames = JSON.parse(readFileSync(index, 'utf8'));
    tints = JSON.parse(readFileSync(tintIndex, 'utf8'));
  } catch { /* first run */ }
  let bytes = 0, fineBytes = 0;
  // Leave a couple of cores free for the rest of the machine.
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData });
    const next = () => {
      const job = jobs.shift();
      if (job) worker.postMessage(job);
      else void worker.terminate().then(() => resolve());
    };
    worker.on('message', ({ normal: output, sharp }: ReturnType<typeof run>) => {
      for (const { name, png } of output.files) { writeFileSync(new URL(`${name}.png`, OUT), png); bytes += png.length; }
      for (const { name, png } of sharp.files) { writeFileSync(new URL(`${name}-sharp.png`, fine), png); fineBytes += png.length; }
      // Shadows differ by time of day, so each picture keeps its own placement.
      for (const [name, frame] of Object.entries(output.frames)) frames[`${name}@${output.files[0]!.name.split('-').at(-1)}`] = round(frame);
      const time = output.files[0]!.name.split('-').at(-1);
      for (const [name, { tint }] of Object.entries(sharp.frames)) if (tint) tints[`${name}@${time}`] = tint;
      next();
    });
    worker.on('error', reject);
    next();
  })));
  const write = (file: URL, entries: Record<string, unknown>) => writeFileSync(file, `{\n${Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`).join(',\n')}\n}\n`);
  write(index, frames);
  write(tintIndex, tints);
  console.log(`Baked ${(bytes / 1024).toFixed(0)} KB of isometric art, and ${(fineBytes / 1024).toFixed(0)} KB for zooming in.`);
}
