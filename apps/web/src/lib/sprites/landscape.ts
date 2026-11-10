import archipelago from './scenes/archipelago.png';
import timberCreek from './scenes/timber-creek.png';
import shepherdsVale from './scenes/shepherds-vale.png';
import snowboundPeaks from './scenes/snowbound-peaks.png';
import clayCanyon from './scenes/clay-canyon.png';
import goldenFields from './scenes/golden-fields.png';

export const DEFAULT_LANDSCAPE = 'archipelago';
export const SCENE_WIDTH = 1024;
export const SCENE_HEIGHT = 572;
export const SCENE_MOTION_VIEWBOX = '0 0 256 143';

export const sceneMarks = {
  water: { path: 'M0 0h6v1H0zM3 2h4v1H3z', fill: '#bdebe7' },
  chimney: { path: 'M0 3h1V2h1V1h2V0h2v1H4v1H2v2H0z', fill: '#e5e7df' },
  smoke: { path: 'M0 2h2V1h2V0h3v1h2v2H4v1H1V3H0z', fill: '#e5e7df' },
  snow: { path: 'M0 0h1v1H0zM3 4h1v1H3zM5 1h1v1H5z', fill: '#f4f6ff' },
  wind: { path: 'M0 0h4v1H0zM4 2h5v1H4z', fill: '#fff0bc' },
};

type SceneMark = keyof typeof sceneMarks;
// Coordinates use the motion viewBox. Negative delays stagger the effects.
type Particle = [mark: SceneMark, x: number, y: number, delay: number];
type SceneArt = { name: string; sprite: string; focus: number; particles: Particle[] };

export const landscapes = {
  archipelago: {
    name: 'Catan Archipelago', sprite: archipelago, focus: .65,
    particles: [
      ['water', 23, 86, -1], ['water', 71, 97, -3], ['water', 48, 115, -2],
      ['water', 97, 129, -4], ['water', 123, 132, -1.5], ['water', 184, 128, -2.5],
      ['water', 213, 129, -3.5], ['water', 238, 135, -1],
      ['chimney', 145, 81, -.7], ['chimney', 163, 83, -2],
      ['chimney', 194, 73, -1.4], ['chimney', 235, 67, -3],
    ],
  },
  'timber-creek': {
    name: 'Timber Creek', sprite: timberCreek, focus: .58,
    particles: [['smoke', 203, 69, -3]],
  },
  'shepherds-vale': {
    name: 'Shepherd’s Vale', sprite: shepherdsVale, focus: .62,
    particles: [['smoke', 207, 39, -2]],
  },
  'snowbound-peaks': {
    name: 'Snowbound Peaks', sprite: snowboundPeaks, focus: .55,
    particles: [
      ['snow', 66, 39, -1], ['snow', 100, 48, -3], ['snow', 127, 34, -4],
      ['snow', 155, 49, -1.5], ['snow', 182, 43, -3.5], ['snow', 204, 55, -2.5],
    ],
  },
  'clay-canyon': {
    name: 'Clay Canyon', sprite: clayCanyon, focus: .64,
    particles: [
      ['smoke', 168, 57, -4], ['smoke', 199, 74, -2],
      ['wind', 83, 85, -3], ['wind', 91, 108, -1], ['wind', 108, 128, -2],
      ['wind', 53, 92, -4.4], ['wind', 61, 101, -2.8], ['wind', 87, 121, -.9],
    ],
  },
  'golden-fields': {
    name: 'Golden Fields', sprite: goldenFields, focus: .61,
    particles: [
      ['wind', 22, 90, -4], ['wind', 60, 94, -2], ['wind', 109, 72, -1],
      ['wind', 134, 76, -3], ['wind', 202, 91, -2.5], ['wind', 222, 93, -3.5],
      ['smoke', 218, 57, -2],
    ],
  },
} satisfies Record<string, SceneArt>;

export type Landscape = keyof typeof landscapes;
