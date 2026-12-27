// The enlarged pictures, twice as detailed as the ones in `art.ts`. Loaded only once someone zooms in.
import tints from '$lib/sprites/iso/sharp/tints.json';
import { ISO_PIXEL, isoArt, type IsoArt } from './art';

// `no-inline` keeps small pictures out of this module, so the names stay recognizable to the service worker.
const files = import.meta.glob<string>('$lib/sprites/iso/sharp/*.png', { eager: true, query: '?url&no-inline', import: 'default' });
/** Same names and places as the normal pictures, keyed `name@time`. */
export const sharpArt = new Map<string, IsoArt>();
for (const [path, href] of Object.entries(files)) {
  const [, name, time] = path.match(/([^/]+)-(day|evening)-sharp\.png$/) ?? [];
  const normal = name && (time === 'day' || time === 'evening') && isoArt(name, time);
  if (!normal) continue;
  const tint = (tints as Record<string, string>)[`${name}@${time}`];
  sharpArt.set(`${name}@${time}`, { ...normal, href, ...(tint ? { tint, tintPixel: ISO_PIXEL / 2 } : {}) });
}
