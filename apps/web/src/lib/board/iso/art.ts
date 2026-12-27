import placements from '$lib/sprites/iso/frames.json';

export type TimeOfDay = 'day' | 'evening';
export interface IsoArt {
  href: string;
  left: number; top: number; width: number; height: number;
  /** Outline of the area in the owner's color, in picture pixels. */
  tint?: string;
  /** Size of a tint pixel in board units, when it is not `ISO_PIXEL`. */
  tintPixel?: number;
  /** Band around a building's walls and roof or a road's curbs, in picture pixels. */
  rim?: string;
}

/** Baked pictures hold three pixels per board unit. */
export const ISO_PIXEL = 1 / 3;

const files = import.meta.glob<string>('$lib/sprites/iso/*.png', { eager: true, query: '?url', import: 'default' });
const art = new Map<string, IsoArt>();
for (const [path, href] of Object.entries(files)) {
  const [, name, time] = path.match(/([^/]+)-(day|evening)\.png$/) ?? [];
  const frame = (placements as Record<string, Omit<IsoArt, 'href'>>)[`${name}@${time}`];
  if (frame) art.set(`${name}@${time}`, { ...frame, href });
}

export const isoArt = (name: string, time: TimeOfDay): IsoArt | undefined => art.get(`${name}@${time}`);

const loaded = new Set<string>();
/** Fetch and decode pictures before they are shown, so the island never appears half-drawn. */
export async function preloadIsoArt(hrefs: Iterable<string>): Promise<void> {
  const wanted = [...new Set(hrefs)].filter((href) => !loaded.has(href));
  await Promise.all(wanted.map(async (href) => {
    const image = new Image();
    image.src = href;
    await image.decode();
    loaded.add(href);
  }));
}
