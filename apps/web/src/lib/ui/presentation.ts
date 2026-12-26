import type { DevCardType, GameEvent, PlayerColor, Resource } from '@catan/game-engine';
import { PORTRAIT_COLORS } from '@catan/game-engine';
import type { SpriteName } from '$lib/sprites/art';

export const resourceLabels: Record<Resource, string> = {
  wood: 'Lumber', brick: 'Brick', sheep: 'Wool', wheat: 'Grain', ore: 'Ore',
};

export const anyCardLabel = 'Any card';

export const awardLabels = {
  longestRoad: { name: 'Longest Road', icon: 'longestRoad' },
  largestArmy: { name: 'Largest Army', icon: 'army' },
} as const;

export interface AwardNotice {
  seq: number;
  award: keyof typeof awardLabels;
  holderName: string;
}

export const devCards: Record<DevCardType, { name: string; art: SpriteName; description: string }> = {
  knight: { name: 'Knight', art: 'devKnight', description: 'Move the robber and steal a resource.' },
  roadBuilding: { name: 'Road Building', art: 'devRoad', description: 'Build two roads for free.' },
  yearOfPlenty: { name: 'Year of Plenty', art: 'devPlenty', description: 'Take two resources from the bank.' },
  monopoly: { name: 'Monopoly', art: 'devMonopoly', description: 'Take all of one resource from your rivals.' },
  victoryPoint: { name: 'Victory Point', art: 'devVictory', description: 'Worth one hidden victory point.' },
};

export const developmentTypes = Object.keys(devCards) as DevCardType[];

const playedDevelopmentCards: Partial<Record<GameEvent['type'], DevCardType>> = {
  knightPlayed: 'knight', roadBuildingStarted: 'roadBuilding',
  yearOfPlentyUsed: 'yearOfPlenty', monopolyUsed: 'monopoly',
};

export function developmentFromEvent(event: GameEvent, viewerId: string | null): DevCardType | undefined {
  if (event.type !== 'devCardBought') return playedDevelopmentCards[event.type];
  if (!viewerId || event.playerId !== viewerId) return undefined;
  return developmentTypes.find((type) => type === event.data?.type);
}

export const playerMarks: Record<PlayerColor, string> = {
  red: '◆', teal: '◒', purple: '⬟', blue: '●', white: '■', orange: '▲', green: '✚', brown: '✦',
};

export const portraitNames = ['The Lancer', 'The Navigator', 'The Warden', 'The Prospector', 'The Ranger', 'The Knight'];

export function portraitColor(index: number) {
  return PORTRAIT_COLORS[index] ?? PORTRAIT_COLORS[0];
}

export function tableAvatar(color: PlayerColor = 'red'): SpriteName {
  if (color === 'white') return 'avatar2';
  if (color === 'brown') return 'avatar3';
  return `portrait-${color}`;
}
