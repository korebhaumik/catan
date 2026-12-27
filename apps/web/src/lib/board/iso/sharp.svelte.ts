import { ISO_PIXEL, isoArt, preloadIsoArt, type IsoArt, type TimeOfDay } from './art';

let shown = $state.raw<{ time: TimeOfDay; art: Map<string, IsoArt> }>();
let request = 0;

/** The best picture on hand: the detailed one while the map is enlarged, else the normal one. */
export const picture = (name: string, time: TimeOfDay): IsoArt | undefined =>
  (shown?.time === time ? shown.art.get(`${name}@${time}`) : undefined) ?? isoArt(name, time);

/** Whether the normal pictures would be stretched, and so look blurry, at this many screen pixels per board unit. */
export const isStretched = (pixelsPerUnit: number) => pixelsPerUnit * ISO_PIXEL > 1.1;

/** Swap in the detailed pictures together, once all are decoded. The normal ones stay if they cannot be fetched. */
export async function sharpen(names: readonly string[], time: TimeOfDay): Promise<void> {
  const mine = ++request;
  try {
    const { sharpArt } = await import('./sharpArt');
    await preloadIsoArt(names.flatMap((name) => sharpArt.get(`${name}@${time}`)?.href ?? []));
    if (mine === request) shown = { time, art: sharpArt };
  } catch (error) {
    console.warn('Could not load the detailed isometric pictures:', error);
  }
}

export function soften(): void {
  request++;
  shown = undefined;
}
