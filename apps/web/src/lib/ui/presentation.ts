import type { DevCardType, PlayerColor, Resource } from '@catan/game-engine';
import type { SpriteName } from '$lib/sprites/art';

export const resourceLabels: Record<Resource, string> = {
  wood: 'Lumber', brick: 'Brick', sheep: 'Wool', wheat: 'Grain', ore: 'Ore',
};

export const devCards: Record<DevCardType, { name: string; art: SpriteName; description: string }> = {
  knight: { name: 'Knight', art: 'knight', description: 'Move the robber and steal a resource.' },
  roadBuilding: { name: 'Road Building', art: 'road', description: 'Build two roads for free.' },
  yearOfPlenty: { name: 'Year of Plenty', art: 'wheat', description: 'Take two resources from the bank.' },
  monopoly: { name: 'Monopoly', art: 'monopoly', description: 'Take all of one resource from your rivals.' },
  victoryPoint: { name: 'Victory Point', art: 'crown', description: 'Worth one hidden victory point.' },
};

export const playerMarks: Record<PlayerColor, string> = {
  red: '◆', blue: '●', white: '■', orange: '▲', green: '✚', brown: '✦',
};

export const portraitNames = ['The Navigator', 'The Warden', 'The Herbalist', 'The Prospector'];

export function avatarName(index: number): SpriteName {
  return `avatar${index % portraitNames.length}` as SpriteName;
}

/** The chosen portrait stays local to this screen. Reserve it before assigning rivals. */
export function tableAvatar(seat: number, viewerSeat: number | undefined, portrait: number): SpriteName {
  if (viewerSeat === undefined) return avatarName(seat);
  if (seat === viewerSeat) return avatarName(portrait);
  const rival = seat - Number(seat > viewerSeat);
  return avatarName(rival + Number(rival >= portrait));
}
