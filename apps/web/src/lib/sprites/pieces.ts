import type { PlayerColor } from '@catan/game-engine';
import { compile, sheet } from './art';

export type Point = { x: number; y: number };
export type SpanKind = 'road' | 'rope' | 'pier' | 'city';

export const pieceStyle = (color: PlayerColor) => [
  `--px-piece:var(--player-${color})`,
  '--px-piece-light:color-mix(in srgb,var(--px-piece) var(--px-piece-tone),var(--px-ivory))',
  '--px-piece-dark:color-mix(in srgb,var(--px-piece) var(--px-piece-tone),var(--px-ink))',
].join(';');

export const roadPatterns: Record<PlayerColor, string> = {
  teal: '6 3 2 3', purple: '2 5 10 5', red: '3 6', blue: '9 4', white: '2 3 2 9', orange: '15 4', green: '3 3 8 5', brown: '2 2',
};

export const pieceMarks: Record<PlayerColor, string> = {
  teal: 'M-3 0h6v3h-6Z', purple: 'M0 -4l4 3-2 4h-4l-2-4Z',
  red: 'M0 -3l3 3-3 3-3-3Z', blue: 'M-3 -2h6v4h-6Z', white: 'M-2 -3h4v6h-4Z',
  orange: 'M0 -3l3 5h-6Z', green: 'M-3 -1h6v2h-6Zm2-2h2v6h-2Z', brown: 'M-3 -3h2v2h-2Zm4 4h2v2H1Z',
};

// Stamp cross sections into a two-unit grid. Every visible edge is made of
// axis-aligned pixels, including the diagonal variants.
export function spanArt(a: Point, b: Point, kind: SpanKind) {
  const pixel = 2;
  const dx = (b.x - a.x) / pixel;
  const dy = (b.y - a.y) / pixel;
  const length = Math.hypot(dx, dy);
  const half = { rope: 1, road: 2, pier: 2, city: 3 }[kind];
  const padding = half + 2;
  const left = Math.floor(Math.min(0, dx)) - padding;
  const top = Math.floor(Math.min(0, dy)) - padding;
  const art = sheet(Math.ceil(Math.abs(dx)) + 2 * padding + 1, Math.ceil(Math.abs(dy)) + 2 * padding + 1);
  const steps = Math.max(1, Math.ceil(length * 2));
  const nx = -dy / (length || 1);
  const ny = dx / (length || 1);

  for (let side = -half - 1; side <= half + 1; side++) {
    for (let step = 0; step <= steps; step++) {
      const distance = step * length / steps;
      const seam = Math.floor(distance) % 4 === 3;
      const post = Math.floor(distance) % 8 === 1;
      const edge = Math.abs(side) === half;
      let color = 'x';
      if (kind === 'rope' && Math.abs(side) <= half) color = seam ? 'b' : side < 0 ? 't' : 'w';
      if (kind !== 'rope' && edge) color = post ? 'B' : side < 0 ? 'A' : 'C';
      if (kind !== 'rope' && Math.abs(side) < half) {
        color = seam ? 'b' : side < 0 ? 't' : post && side === 1 ? 'p' : 'w';
      }
      art.rect(Math.round(dx * step / steps + nx * side) - left,
        Math.round(dy * step / steps + ny * side) - top, 1, 1, color);
    }
  }

  const from = Math.abs(dx) >= Math.abs(dy)
    ? dx >= 0 ? '0 100% 0 0' : '0 0 0 100%'
    : dy >= 0 ? '0 0 100% 0' : '100% 0 0 0';
  return { x: a.x + (left - .5) * pixel, y: a.y + (top - .5) * pixel, pixel, from, ...compile(art.rows()) };
}
