import { crc32, deflateSync } from 'node:zlib';

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function file(width: number, height: number, type: 3 | 6, rows: Buffer, extra: Buffer[] = []) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, type, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), ...extra, chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', new Uint8Array()),
  ]);
}

type Entry = [r: number, g: number, b: number, a: number, count: number];

/** Pick up to 256 colors by splitting the busiest boxes, then settle them on their nearest pixels. */
function choosePalette(entries: Entry[], size: number): number[][] {
  const boxes: Entry[][] = [entries];
  const spread = (box: Entry[]) => {
    let best = 0, channel = 0;
    for (let c = 0; c < 4; c++) {
      let low = 255, high = 0;
      for (const entry of box) { low = Math.min(low, entry[c]!); high = Math.max(high, entry[c]!); }
      if (high - low > best) { best = high - low; channel = c; }
    }
    return { best, channel };
  };
  while (boxes.length < size) {
    let pick = -1, score = 0, axis = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      const { best, channel } = spread(box);
      const value = best * Math.sqrt(box.reduce((sum, entry) => sum + entry[4], 0));
      if (value > score) { score = value; pick = index; axis = channel; }
    });
    if (pick < 0) break;
    const box = boxes[pick]!.sort((a, b) => a[axis]! - b[axis]!);
    const half = box.reduce((sum, entry) => sum + entry[4], 0) / 2;
    let seen = 0, cut = 0;
    while (cut < box.length - 1 && seen < half) seen += box[cut++]![4];
    boxes.splice(pick, 1, box.slice(0, Math.max(1, cut)), box.slice(Math.max(1, cut)));
  }
  let palette = boxes.map((box) => mean(box));
  for (let round = 0; round < 4; round++) {
    const groups: Entry[][] = palette.map(() => []);
    for (const entry of entries) groups[nearest(palette, entry)]!.push(entry);
    palette = groups.map((group, index) => group.length ? mean(group) : palette[index]!);
  }
  return palette;
}

function mean(box: Entry[]) {
  const total = box.reduce((sum, entry) => sum + entry[4], 0);
  return [0, 1, 2, 3].map((c) => box.reduce((sum, entry) => sum + entry[c]! * entry[4], 0) / total);
}

function nearest(palette: number[][], entry: ArrayLike<number>) {
  let best = Infinity, pick = 0;
  for (let index = 0; index < palette.length; index++) {
    const color = palette[index]!;
    let distance = 0;
    for (let c = 0; c < 4; c++) distance += (color[c]! - entry[c]!) ** 2 * (c === 3 ? 2 : 1);
    if (distance < best) { best = distance; pick = index; }
  }
  return pick;
}

/** Encode straight-alpha pixels as a 256-color PNG. */
export function encodePng(rgba: ArrayLike<number>, width: number, height: number): Buffer {
  const counts = new Map<number, number>();
  const keys = new Uint32Array(width * height);
  const step = (value: number, bits: number) => Math.min(255, Math.round(value / (256 >> bits)) * (256 >> bits));
  for (let at = 0; at < keys.length; at++) {
    const a = step(rgba[at * 4 + 3]!, 5);
    const key = a < 6 ? 0
      : ((step(rgba[at * 4]!, 7) << 24) | (step(rgba[at * 4 + 1]!, 7) << 16) | (step(rgba[at * 4 + 2]!, 7) << 8) | a) >>> 0;
    keys[at] = key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const unpack = (key: number, count = 0): Entry => [key >>> 24, key >>> 16 & 255, key >>> 8 & 255, key & 255, count];
  const palette = [[0, 0, 0, 0], ...choosePalette([...counts].filter(([key]) => key).map(([key, count]) => unpack(key, count)), 255)];
  const lookup = new Map([...counts.keys()].map((key) => [key, key ? nearest(palette, unpack(key)) : 0]));
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows[y * (width + 1) + x + 1] = lookup.get(keys[y * width + x]!)!;
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return file(width, height, 3, rows, [
    chunk('PLTE', Uint8Array.from(palette.flatMap((color) => color.slice(0, 3).map(byte)))),
    chunk('tRNS', Uint8Array.from(palette.map((color) => byte(color[3]!)))),
  ]);
}
