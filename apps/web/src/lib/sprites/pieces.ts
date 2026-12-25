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

/** Swatch for one pixel of a span: `along` counts from a, `across` from the lit side to the shaded side. */
function spanInk(kind: SpanKind, half: number, along: number, across: number): string {
  if (Math.abs(across) > half) return 'x';
  const seam = along % 4 === 3;
  if (kind === 'rope') return seam ? 'b' : across < 0 ? 't' : 'w';
  if (across === -half) return 'B';
  if (across === half) return 'C';
  // Roads are cobbled in the owner's color: two lanes of staggered stones.
  if (kind === 'road') return across === 0 || (across < 0 ? seam : along % 4 === 1) ? 'C' : 'A';
  return seam ? 'b' : across < 0 ? 't' : 'w';
}

// Draw on a two-unit grid, one column (or row, for steep spans) at a time. Slanted
// spans become even stair-steps, so stones and outlines stay crisp at every angle.
export function spanArt(a: Point, b: Point, kind: SpanKind) {
  const pixel = 2;
  const dx = (b.x - a.x) / pixel;
  const dy = (b.y - a.y) / pixel;
  const flat = Math.abs(dx) >= Math.abs(dy);
  const run = flat ? dx : dy;
  const rise = flat ? dy : dx;
  const thickness = { rope: 1, road: 3, pier: 2, city: 3 }[kind] + 1;
  // A slanted span needs a taller slice to look as wide as a straight one.
  const half = Math.round(thickness * Math.hypot(dx, dy) / (Math.abs(run) || 1)) - 1;
  const padding = half + 2;
  const left = Math.floor(Math.min(0, dx)) - padding;
  const top = Math.floor(Math.min(0, dy)) - padding;
  const art = sheet(Math.ceil(Math.abs(dx)) + 2 * padding + 1, Math.ceil(Math.abs(dy)) + 2 * padding + 1);
  const steps = Math.round(Math.abs(run));

  for (let along = 0; along <= steps; along++) {
    const main = Math.round(run * along / (steps || 1));
    const middle = Math.round(rise * along / (steps || 1));
    // Negative is up or left, the side the light falls on.
    for (let across = -half - 1; across <= half + 1; across++) {
      const x = flat ? main : middle + across;
      const y = flat ? middle + across : main;
      art.rect(x - left, y - top, 1, 1, spanInk(kind, half, along, across));
    }
  }

  const from = Math.abs(dx) >= Math.abs(dy)
    ? dx >= 0 ? '0 100% 0 0' : '0 0 0 100%'
    : dy >= 0 ? '0 0 100% 0' : '100% 0 0 0';
  return { x: a.x + (left - .5) * pixel, y: a.y + (top - .5) * pixel, pixel, from, ...compile(art.rows()) };
}
