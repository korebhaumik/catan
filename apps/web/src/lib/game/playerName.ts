/** Longest name the server accepts. */
export const MAX_PLAYER_NAME_LENGTH = 24;

export const NAME_KEY = 'catan.playerName';
/** Set once this browser has joined or renamed with a name of its own, even if that name is "Player". */
export const NAME_CHOSEN_KEY = 'catan.playerNameChosen';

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

/**
 * The name a player picked, or null when it is blank or the old shared default.
 * Pass `explicit` when the player is known to have picked it, so "Player" counts too.
 */
export function chosenPlayerName(name: string | null | undefined, explicit = false): string | null {
  const trimmed = name?.trim().slice(0, MAX_PLAYER_NAME_LENGTH).trim();
  return trimmed && (explicit || trimmed !== DEFAULT_NAME) ? trimmed : null;
}
