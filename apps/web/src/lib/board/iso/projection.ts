import { BOARD_RADIUS } from '../viewport';

type Point = { x: number; y: number };

/** Flat distances shrink by this much up the screen when seen from 35.26 degrees, the true isometric angle. */
export const TILT = Math.sqrt(1 / 3);
/** How far the sea lies below the ground on screen. The baked cliffs are 12 units high. */
export const SEA_DROP = 12 * Math.sqrt(2 / 3);
/** Signs of the southern harbors hang lower than the northern ones rise, so the scene sits a little high. */
export const SCENE_SHIFT = -4;

/** Place a point of the flat board on the tilted ground. */
export const project = ({ x, y }: Point): Point => ({ x, y: y * TILT });

/** Size of the isometric scene, including docks, signs and tall scenery. Takes engine vertices in hex radii. */
export function isoDimensions(vertices: readonly Point[]) {
  const reach = (axis: 'x' | 'y') => BOARD_RADIUS * Math.max(...vertices.map((vertex) => Math.abs(vertex[axis])));
  return { width: 2 * Math.ceil(reach('x')) + 170, height: 2 * Math.ceil(reach('y') * TILT) + 152 };
}

export type RoadWay = 'upright' | 'falling' | 'rising';
/** Which of the three road pictures runs from `a` to `b`. */
export function roadWay(a: Point, b: Point): RoadWay {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) < 1) return 'upright';
  return dx * dy > 0 ? 'falling' : 'rising';
}

/** Which way a harbor faces, counted clockwise from east in steps of 60 degrees. */
export function harborSide(land: Point, edge: Point): number {
  return (Math.round(Math.atan2(edge.y - land.y, edge.x - land.x) / (Math.PI / 3)) + 6) % 6;
}

/** Distance from the coast to the middle of a dock, matching the baked art. */
const DOCK = 40;
export function dockPosition(edge: Point, side: number): Point {
  const angle = side * Math.PI / 3;
  return { x: edge.x + Math.cos(angle) * DOCK, y: edge.y + Math.sin(angle) * DOCK };
}
