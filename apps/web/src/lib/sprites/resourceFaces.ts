import type { Resource } from '@catan/game-engine';
import brick from './resources/brick.png';
import grain from './resources/grain.png';
import lumber from './resources/lumber.png';
import ore from './resources/ore.png';
import wool from './resources/wool.png';

/** Illustrated card faces, shared by the hand and by cards in flight. */
export const resourceFaces: Record<Resource, string> = { wood: lumber, brick, sheep: wool, wheat: grain, ore };
