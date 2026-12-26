import { describe, expect, it } from 'vitest';
import { spanArt } from './pieces';

const area = (d: string) => [...d.matchAll(/h(\d+)v1/g)].reduce((sum, [, width]) => sum + Number(width), 0);

describe('road art', () => {
  it.each([[0, 62], [54, 31], [54, -31], [-54, 31]])('is mostly the owner\'s color toward %i,%i', (x, y) => {
    const { paths } = spanArt({ x: 0, y: 0 }, { x, y }, 'road');
    const total = paths.reduce((sum, { d }) => sum + area(d), 0);
    const owned = paths.filter(({ fill }) => fill.includes('--px-piece')).reduce((sum, { d }) => sum + area(d), 0);
    expect(owned / total).toBeGreaterThan(.7);
  });
});

describe('road joints', () => {
  const center = { x: 0, y: 0 };
  const ends = { up: { x: 0, y: -80 }, down: { x: 0, y: 80 }, upLeft: { x: -69, y: -40 }, upRight: { x: 69, y: -40 }, downLeft: { x: -69, y: 40 }, downRight: { x: 69, y: 40 } };

  /** Every painted pixel of a road, by its place on the shared board grid. */
  function pixels({ x, y, pixel, paths }: ReturnType<typeof spanArt>) {
    return paths.flatMap(({ fill, d }) => [...d.matchAll(/M(\d+) (\d+)h(\d+)v1/g)].flatMap(([, left, top, width]) =>
      Array.from({ length: Number(width) }, (_, i) => ({
        x: Math.round(x / pixel + .5) + Number(left) + i, y: Math.round(y / pixel + .5) + Number(top), fill,
      }))));
  }

  it.each([
    [['up', 'downLeft']], [['up', 'downRight']], [['down', 'upLeft']], [['down', 'upRight']],
    [['up', 'downLeft', 'downRight']], [['down', 'upLeft', 'upRight']],
  ] as (keyof typeof ends)[][][])('%j meet inside one unbroken outline', (names) => {
    const painted = new Map<string, string>();
    for (const name of names) {
      const a = names.filter((other) => other !== name).map((other) => ends[other]);
      for (const { x, y, fill } of pixels(spanArt(center, ends[name], 'road', { a, b: [] }))) painted.set(`${x},${y}`, fill);
    }
    const ink = 'var(--px-ink)';
    const leaks = [...painted].filter(([key, fill]) => {
      const [x, y] = key.split(',').map(Number);
      // Far from the joint the roads simply stop, so only look around it.
      if (fill === ink || Math.hypot(x, y) > 14) return false;
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !painted.has(`${x + dx},${y + dy}`));
    });
    expect(leaks).toEqual([]);
  });
});
