import { readFileSync } from 'node:fs';
import { hex, type Rgb } from './volume.ts';

// Models use the game's own swatches, read from tokens.css so there is one palette.
const css = readFileSync(new URL('../../src/lib/ui/tokens.css', import.meta.url), 'utf8');
const swatches = new Map([...css.matchAll(/--px-([a-z-]+):\s*(#[0-9a-f]{6})/g)].map(([, name, value]) => [name!, hex(value!)]));

export function px(name: string): Rgb {
  const color = swatches.get(name);
  if (!color) throw new Error(`Unknown swatch --px-${name}`);
  return color;
}
