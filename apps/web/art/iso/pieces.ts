import { box, disc, house, ownerShingles, vary } from './models.ts';
import { px } from './palette.ts';
import { HEX_HALF, HEX_RADIUS, Volume, glow, mix, random, tint, type Paint } from './volume.ts';

type Rand = () => number;
const WINDOW = glow([255, 205, 96]);
const plaster = mix(px('ivory'), px('paper'), .25);
const masonry = mix(px('snow'), px('stone'), .45);

/** A cottage with a stone footing, timber corners and a roof in the owner's color. */
export function settlement() {
  const volume = new Volume(28, 48), rand = random(11);
  volume.stand(0, 1, (put) => {
    disc(put, 0, 10, () => vary(mix(px('tan'), px('paper'), .3), rand, .07));
    house((i, j, k, paint) => put(i, j, k + 1, paint), rand, {
      wide: 14, deep: 11, tall: 7, wall: plaster, roof: ownerShingles, ridge: 'i', door: 'left',
    });
    // Chimney, flower boxes and a barrel.
    box(put, [-5, -3, 10], [2, 2, 8], () => vary(px('stone'), rand, .12));
    box(put, [-5, -3, 18], [2, 2, 1], px('shadow'));
    box(put, [7, 3, 1], [2, 2, 3], (_i, _j, k) => k === 1 ? px('bark') : px('wood'));
    box(put, [-6, 6, 3], [2, 1, 1], px('coral')); box(put, [4, 6, 3], [2, 1, 1], px('coral'));
  }, 0);
  return volume;
}

/** A walled city: gatehouse, great hall and two round towers. */
export function city() {
  const volume = new Volume(36, 60), rand = random(23);
  const stone = (k: number): Paint => vary(k < 2 ? px('stone') : masonry, rand, .07);
  volume.stand(0, 0, (put) => {
    disc(put, 0, 13.2, () => vary(mix(px('tan'), px('stone'), .4), rand, .08));
    // Curtain wall with battlements.
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== 9) continue;
      const tall = 5 + ((i + j) & 1 ? 0 : 1);
      for (let k = 1; k <= tall; k++) put(i, j, k, stone(k));
    }
    // Great hall.
    house((i, j, k, paint) => put(i, j - 1, k + 1, paint), rand, {
      wide: 11, deep: 9, tall: 9, wall: mix(plaster, masonry, .4), roof: ownerShingles, ridge: 'i', door: 'left', timber: px('stone'),
    });
    const tower = (ci: number, cj: number, radius: number, tall: number) => {
      for (let k = 1; k <= tall; k++) disc(put, k, radius + (k > tall - 2 ? .7 : 0), () => stone(k), ci, cj);
      for (let k = 0; k <= radius * 2 + 1; k++) disc(put, tall + 1 + k, (radius + 1.1) * (1 - k / (radius * 2 + 2)), () => tint(.92 + rand() * .12), ci, cj);
      box(put, [ci, cj + Math.floor(radius), tall - 5], [1, 1, 2], WINDOW);
      box(put, [ci + Math.floor(radius), cj, tall - 5], [1, 1, 2], WINDOW);
    };
    tower(-8, -6, 3.2, 15);
    tower(8, -8, 2.6, 11);
    tower(-9, 9, 2.4, 7);
    tower(9, 9, 2.4, 7);
    // Gate with a banner on each side.
    box(put, [-2, 9, 1], [5, 1, 7], (_i, _j, k) => stone(k + 1));
    box(put, [-1, 10, 1], [3, 1, 4], px('bark'));
    box(put, [-1, 9, 1], [3, 1, 4], px('bark'));
    box(put, [-5, 10, 2], [2, 1, 4], tint(1.02)); box(put, [4, 10, 2], [2, 1, 4], tint(1.02));
    box(put, [10, -3, 2], [1, 2, 4], tint(1.02)); box(put, [10, 3, 2], [1, 2, 4], tint(1.02));
    // Flag on the keep.
    box(put, [-8, -6, 24], [1, 1, 5], px('bark'));
    box(put, [-7, -6, 26], [4, 1, 3], (i, _j, k) => i === 3 && k === 1 ? null : tint(1.05));
  }, 0);
  return volume;
}

/** The three directions a hex edge can run, as the far end relative to the middle. */
export const ROADS = { upright: [0, HEX_RADIUS / 2], falling: [HEX_HALF / 2, HEX_RADIUS / 4], rising: [HEX_HALF / 2, -HEX_RADIUS / 4] } as const;

/** A raised causeway cobbled in the owner's color. */
export function road(direction: keyof typeof ROADS) {
  const volume = new Volume(38, 12, 1), rand = random(31);
  const [ex, ey] = ROADS[direction];
  const reach = Math.hypot(ex, ey), ux = ex / reach, uy = ey / reach;
  volume.columns((x, y, i, j) => {
    const along = x * ux + y * uy, across = Math.abs(y * ux - x * uy);
    const end = Math.abs(along) - reach;
    if (across > 5.6 || end > 0 || Math.hypot(Math.max(0, end + 4), across) > 6) return;
    // Two rows of large setts between raised curbs, staggered like brickwork.
    const row = y * ux - x * uy > 0 ? 0 : 3.2;
    const sett = (along + row + 320) / 6.4, stone = Math.floor(sett);
    const curb = across > 4.1;
    const seam = !curb && (sett - stone < .2 || across < .55);
    const shade = ((stone * 7 + (row ? 3 : 0)) % 5) * .03;
    for (let k = 0; k < (curb ? 4 : 3); k++) volume.put(i, j, k, tint(curb ? 1.12 : seam ? .52 : .93 - shade + (rand() - .5) * .04));
  });
  return volume;
}

/** A round paved joint where one player's roads meet without a building. */
export function joint() {
  const volume = new Volume(10, 12, 1), rand = random(37);
  volume.columns((x, y, i, j) => {
    const d = Math.hypot(x, y);
    if (d > 6.4) return;
    for (let k = 0; k < (d > 4.6 ? 4 : 3); k++) volume.put(i, j, k, tint(d > 4.6 ? 1.02 : .86 + rand() * .1));
  });
  return volume;
}

/** The robber: a hooded figure in a sweeping cloak, with lit eyes, a dagger and a sack of stolen goods. */
export function robber() {
  const volume = new Volume(24, 46, 1.25), rand = random(41);
  const cloak = mix(px('violet'), px('arcane'), .3), fold = mix(px('violet'), px('shadow'), .6), hem = px('arcane');
  volume.stand(0, 0, (put) => {
    // The cloak flares at the ground and narrows to the shoulders.
    for (let k = 0; k < 15; k++) {
      const t = k / 15, radius = 8.6 - 5.2 * t ** .72;
      disc(put, k, radius, (i, j) => {
        const turn = Math.atan2(j, i), pleat = Math.sin(turn * 9 + k * .12);
        if (Math.hypot(i, j) > radius - .2 + pleat * .9 && k < 11) return null;
        if (k < 1) return hem;
        // The front hangs open over a dark tunic.
        if (Math.abs(turn - Math.PI / 4) < .3 && k < 12) return vary(px('shadow'), rand, .05);
        return vary(pleat > .15 ? cloak : fold, rand, .05);
      });
    }
    // Shoulders, then a deep hood that ends in a point behind the head.
    disc(put, 14, 5.2, () => vary(cloak, rand, .05));
    disc(put, 15, 5.4, () => vary(cloak, rand, .05));
    disc(put, 16, 4.6, () => vary(fold, rand, .05));
    for (let k = 0; k < 11; k++) {
      const radius = k < 6 ? 4.7 : 4.7 - (k - 5) * .82, lean = k < 6 ? 0 : -Math.floor((k - 5) / 2);
      disc(put, 17 + k, radius, (i, j) => {
        const face = i + j > 2.6 && Math.abs(i - j) < 4.6 && k > 0 && k < 6;
        return face ? px('ink') : vary(k === 0 ? hem : cloak, rand, .05);
      }, lean, lean);
    }
    for (const [i, j] of [[4, 1], [4, 0], [1, 4], [0, 4]] as const) put(i, j, 20, glow([255, 222, 120]));
    disc(put, 8, 5.6, (i, j) => Math.hypot(i, j) > 4.2 ? px('amber') : null);
    box(put, [4, 3, 8], [1, 1, 1], px('gold'));
    // Dagger held out on the right, sack on the left.
    box(put, [6, 0, 10], [3, 2, 2], cloak);
    box(put, [8, 1, 9], [1, 1, 3], px('bark'));
    box(put, [7, 1, 12], [3, 1, 1], px('gold'));
    box(put, [8, 1, 13], [1, 1, 7], px('snow'));
    for (let k = 0; k < 9; k++) disc(put, k, 4.7 * Math.sin((k + 1.8) / 11 * Math.PI) + .3, () => vary(mix(px('wood'), px('tan'), .55), rand, .09), -5, 8);
    box(put, [-5, 8, 9], [1, 1, 2], px('gold')); box(put, [-6, 8, 9], [3, 1, 1], px('gold'));
  }, 0);
  return volume;
}

const plank = (rand: Rand, at: number): Paint => vary(at % 3 === 0 ? px('bark') : mix(px('wood'), px('tan'), .35), rand, .08);

/** Distance from the coast to the middle of the dock. */
export const DOCK = 40;

/** A dock and its two gangways, for a harbor facing one of the six directions. `side` counts clockwise from east. */
export function harbor(side: number, land: number) {
  const volume = new Volume(74, 30), rand = random(53 + side);
  const angle = side * Math.PI / 3;
  const nx = Math.cos(angle), ny = Math.sin(angle), tx = -ny, ty = nx;
  const deck = 4;
  volume.columns((x, y, i, j) => {
    // Place the dock in the middle of the picture.
    const out = x * nx + y * ny, along = x * tx + y * ty;
    if (Math.abs(out) < 9.5 && Math.abs(along) < 14.5) {
      const post = Math.abs(Math.abs(out) - 8) < 1.3 && Math.abs(Math.abs(along) - 13) < 1.3;
      for (let k = post ? 0 : deck - 1; k < (post ? deck + 2 : deck); k++) volume.put(i, j, k, post ? vary(px('bark'), rand, .1) : plank(rand, Math.floor(along / 1.5) + 90));
      return;
    }
    for (const end of [-1, 1]) {
      const fromOut = -7, fromAlong = end * 9, toOut = -DOCK + 4, toAlong = end * (HEX_RADIUS / 2 - 3);
      const dOut = toOut - fromOut, dAlong = toAlong - fromAlong, length = Math.hypot(dOut, dAlong);
      const t = ((out - fromOut) * dOut + (along - fromAlong) * dAlong) / length ** 2;
      const across = ((out - fromOut) * dAlong - (along - fromAlong) * dOut) / length;
      if (t < 0 || t > 1 || Math.abs(across) > 3.4) continue;
      const level = Math.round(deck + (land / volume.size - deck) * t);
      volume.put(i, j, level - 1, plank(rand, Math.floor(t * length / 1.5)));
      const post = Math.abs(across) > 2.3 && Math.abs((t * length + 3) % 11 - 5) < .8;
      if (post) for (let k = 0; k < level + 2; k++) volume.put(i, j, k, vary(px('bark'), rand, .1));
    }
  });
  // Cargo waiting on the deck.
  const cargo = (out: number, along: number, draw: Parameters<Volume['stand']>[2]) => volume.stand(out * nx + along * tx, out * ny + along * ty, draw, deck);
  cargo(-4, 9, (put) => box(put, [-1, -1, 0], [3, 3, 3], (i, _j, k) => i === 1 || k === 1 ? px('tan') : px('wood')));
  cargo(4, 9, (put) => { for (let k = 0; k < 3; k++) disc(put, k, 1.3, k === 1 ? px('bark') : px('wood')); });
  cargo(-4, -9, (put) => { for (let k = 0; k < 3; k++) disc(put, k, 1.5 - k * .3, vary(px('paper'), rand, .06)); });
  cargo(6, -11, (put) => { box(put, [0, 0, 0], [1, 1, 6], px('bark')); put(0, 0, 6, WINDOW); put(0, 0, 7, px('shadow')); });
  return volume;
}

/** A small galleon under sail. `turned` points its bow down-right instead of down-left. */
export function ship(turned: boolean, owned: boolean) {
  const volume = new Volume(30, 56), rand = random(61);
  volume.stand(0, 0, (raw) => {
    // `a` runs from stern to bow and `b` across the deck.
    const put = (a: number, b: number, k: number, paint: Paint) => turned ? raw(a, b, k, paint) : raw(b, a, k, paint);
    const half = (a: number) => a > 5 ? 3.4 - (a - 5) * .62 : a < -7 ? 2.8 : 3.4;
    for (let a = -10; a <= 10; a++) for (let b = -4; b <= 4; b++) {
      const width = half(a);
      const sheer = 4 + (a < -5 ? 3 : a > 6 ? 2 : 0);
      for (let k = 0; k < sheer; k++) {
        if (Math.abs(b) > width - (k === 0 ? 1.1 : 0)) continue;
        const rail = Math.abs(b) > width - 1 || a === -10;
        if (!rail && k > 2 + (a < -5 ? 3 : 0)) continue;
        put(a, b, k, vary(k === sheer - 1 && rail ? px('gold') : rail ? k === 2 ? px('tan') : px('wood') : px('tan'), rand, .06));
      }
    }
    for (let step = 0; step < 5; step++) put(10 + step, 0, 5 + Math.floor(step / 2), px('bark'));
    put(-10, -1, 5, WINDOW); put(-10, 1, 5, WINDOW);
    const cloth = (shade: number): Paint => owned ? tint(shade) : mix(px('ivory'), px('snow'), .3).map((c) => c * shade) as [number, number, number];
    const mast = (at: number, tall: number, span: number, levels: number, base: number) => {
      for (let k = 3; k < tall; k++) put(at, 0, k, px('bark'));
      for (let k = 0; k < levels; k++) {
        const belly = Math.round(1.6 * Math.sin((k + .6) / levels * Math.PI));
        const wide = span - (k > levels * .6 ? 1 : 0);
        for (let b = -wide; b <= wide; b++) put(at + 1 + belly, b, base + k, cloth(k % 4 === 3 ? .9 : 1));
      }
      for (let b = -span - 1; b <= span + 1; b++) put(at, b, base + levels, px('bark'));
    };
    mast(-2, 26, 4, 9, 7);
    mast(-2, 26, 3, 6, 18);
    mast(5, 21, 3, 8, 7);
    mast(-7, 18, 2, 6, 10);
    for (let a = 1; a < 5; a++) put(-2 - a, 0, 26, owned ? tint(1.05) : px('red'));
    for (let a = 1; a < 4; a++) put(-2 - a, 0, 25, owned ? tint(.95) : px('red'));
  }, 0);
  return volume;
}

/** Four lattice sails, turned by a step of the quarter circle they repeat in. */
export const SAIL_FRAMES = 6;
export function sails(frame: number) {
  const volume = new Volume(24, 48, 1), rand = random(71);
  const hub = 24, middle = volume.nx / 2;
  for (let k = 0; k < 48; k++) for (let i = -23; i <= 23; i++) {
    const angle = Math.atan2(k - hub, i) - frame / SAIL_FRAMES * Math.PI / 2;
    const r = Math.hypot(k - hub, i);
    const quarter = ((angle % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const along = r * Math.cos(quarter), across = r * Math.sin(quarter);
    if (r < 1.8) { volume.put(middle + i, middle, k, px('bark')); volume.put(middle + i, middle + 1, k, px('amber')); continue; }
    if (along > 18.5) continue;
    if (across < 1 || r * Math.sin(Math.PI / 2 - quarter) < .01) volume.put(middle + i, middle, k, px('bark'));
    else if (along > 4 && across < 5.6) {
      const lattice = Math.round(along) % 5 === 0 || across > 4.5;
      volume.put(middle + i, middle, k, vary(lattice ? px('wood') : mix(px('ivory'), px('paper'), .2), rand, .04));
    }
  }
  return volume;
}

/** A small fair-weather cloud. */
export function cloud(kind: number) {
  const volume = new Volume(78, 48, 3), rand = random(83 + kind * 5);
  const puffs = [
    [[0, 0, 5, 6], [7, -2, 4, 4.6], [-7, 2, 4, 4.4], [2, 5, 3, 3.6], [12, -4, 3, 2.8]],
    [[0, 0, 4, 4.8], [6, 0, 3, 3.6], [-5, 3, 3, 3.4]],
    [[-6, 4, 5, 5.4], [2, 0, 5, 6.4], [10, -5, 4, 4.6], [15, -9, 3, 2.8], [-12, 8, 3, 3.2]],
  ][kind]!;
  volume.stand(0, 0, (put) => {
    for (const [i, j, k, radius] of puffs as [number, number, number, number][]) {
      for (let dk = -Math.ceil(radius); dk <= radius; dk++) for (let dj = -Math.ceil(radius); dj <= radius; dj++) for (let di = -Math.ceil(radius); di <= radius; di++) {
        // Flat bases, billowing tops.
        if (di * di + dj * dj + (dk < 0 ? dk * 2.4 : dk * 1.15) ** 2 <= radius * radius) put(i + di, j + dj, k + dk, vary([246, 249, 250], rand, .02));
      }
    }
  }, 0);
  return volume;
}
