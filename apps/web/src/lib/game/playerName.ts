/** Longest name the server accepts. */
export const MAX_PLAYER_NAME_LENGTH = 24;

const DEFAULT_NAME = 'Player';
// Words stay within eight letters so a name also fits the 18-character local name field.
const ADJECTIVES = [
  'bold', 'brave', 'breezy', 'canny', 'cheery', 'clever', 'cosmic', 'crafty', 'daring', 'dapper', 'dizzy', 'eager',
  'fabled', 'feisty', 'gentle', 'golden', 'grumpy', 'hasty', 'jolly', 'lucky', 'mellow', 'mighty', 'nimble', 'paid',
  'plucky', 'quiet', 'rowdy', 'rusty', 'salty', 'shrewd', 'sleepy', 'sly', 'sneaky', 'stormy', 'sunny', 'witty',
] as const;
const NOUNS = [
  'admiral', 'badger', 'baker', 'bandit', 'baron', 'captain', 'corsair', 'falcon', 'farmer', 'fox', 'heron', 'knight',
  'lobster', 'mariner', 'mason', 'merchant', 'miner', 'monk', 'nomad', 'otter', 'pilgrim', 'pirate', 'puffin', 'raider',
  'ranger', 'rascal', 'robber', 'rogue', 'sailor', 'scout', 'settler', 'shepherd', 'skipper', 'trader', 'walrus', 'weaver',
] as const;

function pick(words: readonly string[], random: () => number): string {
  return words[Math.floor(random() * words.length)];
}

/** A friendly starting name such as "paid-rascal". */
export function randomPlayerName(random: () => number = Math.random): string {
  return `${pick(ADJECTIVES, random)}-${pick(NOUNS, random)}`;
}

/** The name a player picked, or null when it is blank or the old shared default. */
export function chosenPlayerName(name: string | null | undefined): string | null {
  const trimmed = name?.trim().slice(0, MAX_PLAYER_NAME_LENGTH).trim();
  return trimmed && trimmed !== DEFAULT_NAME ? trimmed : null;
}
