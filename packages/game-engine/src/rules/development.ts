import type { DevCardType, GameState, PlayerId } from '../model/types';
import { shuffle } from '../rng';
import type { RngState } from '../model/types';

export function createDevDeck(rng: RngState, expanded = false): DevCardType[] {
  const progressCards = expanded ? 3 : 2;
  const deck: DevCardType[] = [
    ...Array.from({ length: expanded ? 20 : 14 }, () => 'knight' as const),
    ...Array.from({ length: 5 }, () => 'victoryPoint' as const),
    ...Array.from({ length: progressCards }, () => 'roadBuilding' as const),
    ...Array.from({ length: progressCards }, () => 'yearOfPlenty' as const),
    ...Array.from({ length: progressCards }, () => 'monopoly' as const),
  ];
  return shuffle(rng, deck);
}

export function findPlayableCard(
  state: GameState,
  playerId: PlayerId,
  type: DevCardType,
): string | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return null;
  const card = player.devCards.find(
    (candidate) => candidate.type === type && candidate.boughtOnTurn < state.turnNumber,
  );
  return card?.id ?? null;
}
