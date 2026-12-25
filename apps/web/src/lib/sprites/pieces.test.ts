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
