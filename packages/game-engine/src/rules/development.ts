import type { DevCardType, GameState, PlayerId } from '../model/types';
import { shuffle } from '../rng';
import type { RngState } from '../model/types';

export function createDevDeck(rng: RngState): DevCardType[] {
  const deck: DevCardType[] = [
    ...Array.from({ length: 14 }, () => 'knight' as const),
    ...Array.from({ length: 5 }, () => 'victoryPoint' as const),
    ...Array.from({ length: 2 }, () => 'roadBuilding' as const),
    ...Array.from({ length: 2 }, () => 'yearOfPlenty' as const),
    ...Array.from({ length: 2 }, () => 'monopoly' as const),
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
