import type { Terrain } from '@catan/game-engine';
import { describe, expect, it } from 'vitest';
import { BOARD_RADIUS } from '../viewport';
import { isoArt } from './art';
import { TILT, dockPosition, harborSide, isoDimensions, project, roadWay } from './projection';
import { sharpArt } from './sharpArt';
import { MILL_TILE, tileArt } from './scenery';

const R = BOARD_RADIUS;
const corners = [30, 90, 150, 210, 270, 330].map((degrees) => {
  const angle = degrees * Math.PI / 180;
  return { x: Math.cos(angle) * R, y: Math.sin(angle) * R };
});

describe('isometric projection', () => {
  it('tilts the ground without moving anything sideways', () => {
    expect(project({ x: 40, y: 0 })).toEqual({ x: 40, y: 0 });
    expect(project({ x: -12, y: 60 }).x).toBe(-12);
    expect(project({ x: -12, y: 60 }).y).toBeCloseTo(60 * TILT);
  });

  it('picks the road picture for every side of a tile, in both directions', () => {
    const ways = corners.map((from, i) => [from, corners[(i + 1) % 6]!] as const);
    expect(ways.map(([a, b]) => roadWay(project(a), project(b)))).toEqual(['rising', 'falling', 'upright', 'rising', 'falling', 'upright']);
    for (const [a, b] of ways) expect(roadWay(b, a)).toBe(roadWay(a, b));
  });

  it('turns each harbor away from its tile and sets the dock off the coast', () => {
    for (let side = 0; side < 6; side++) {
      const angle = side * Math.PI / 3, reach = R * Math.sqrt(3) / 2;
      const land = { x: 100, y: -50 };
      const edge = { x: land.x + Math.cos(angle) * reach, y: land.y + Math.sin(angle) * reach };
      expect(harborSide(land, edge)).toBe(side);
      const dock = dockPosition(edge, side);
      expect(Math.hypot(dock.x - land.x, dock.y - land.y)).toBeGreaterThan(reach);
    }
  });

  it('frames wide and tall islands symmetrically around the centre', () => {
    const wide = isoDimensions([{ x: -6, y: 1 }, { x: 5, y: -1 }]);
    const tall = isoDimensions([{ x: -1, y: 1 }, { x: 1, y: -6 }]);
    expect(wide.width).toBeGreaterThan(2 * 6 * R);
    expect(tall.height).toBeGreaterThan(2 * 6 * R * TILT);
    expect(wide.width).toBeGreaterThan(wide.height);
  });
});

describe('baked art', () => {
  const terrains: Terrain[] = ['forest', 'hill', 'pasture', 'field', 'mountain', 'desert'];
  const tiles = terrains.flatMap((terrain) => [0, 1, 2].flatMap((r) => {
    const name = tileArt({ terrain, q: 0, r });
    return [name, `${name}-crown`];
  }));
  const pieces = ['settlement', 'city', 'robber', 'joint', 'sails', 'road-upright', 'road-falling', 'road-rising',
    'ship-left', 'ship-right', 'ship-left-owned', 'ship-right-owned', 'cloud-0', 'cloud-1', 'cloud-2',
    ...[0, 1, 2, 3, 4, 5].map((side) => `harbor-${side}`)];

  it.each(['day', 'evening'] as const)('has a picture and a placement for everything on the %s board', (time) => {
    expect([...tiles, ...pieces].filter((name) => !isoArt(name, time))).toEqual([]);
  });

  it('has a detailed version of every picture for zooming in, in the same place', () => {
    for (const time of ['day', 'evening'] as const) {
      for (const name of [...tiles, ...pieces]) {
        const normal = isoArt(name, time)!, sharp = sharpArt.get(`${name}@${time}`);
        expect(sharp, name).toMatchObject({ left: normal.left, top: normal.top, width: normal.width, height: normal.height });
        expect(Boolean(sharp!.tint), name).toBe(Boolean(normal.tint));
      }
    }
  });

  it('marks the owner-colored area on every piece', () => {
    for (const name of ['settlement', 'city', 'joint', 'road-upright', 'road-falling', 'road-rising', 'ship-left-owned']) {
      expect(isoArt(name, 'day')?.tint, name).toBeTruthy();
    }
  });

  it('keeps the windmill on a tile that exists', () => {
    expect(tiles).toContain(MILL_TILE);
  });
});
