import { describe, expect, it } from 'vitest';
import { chosenPlayerName, MAX_PLAYER_NAME_LENGTH, randomPlayerName } from './playerName';

describe('player names', () => {
  it('builds a short hyphenated name across the whole random range', () => {
    for (let step = 0; step < 100; step += 1) {
      const name = randomPlayerName(() => step / 100);
      expect(name).toMatch(/^[a-z]+-[a-z]+$/);
      expect(name.length).toBeLessThanOrEqual(18);
    }
    expect(randomPlayerName(() => 0)).not.toBe(randomPlayerName(() => 0.999));
  });

  it('keeps a picked name and treats blanks and the old default as unset', () => {
    expect(chosenPlayerName('  Mira ')).toBe('Mira');
    expect(chosenPlayerName('x'.repeat(40))).toHaveLength(MAX_PLAYER_NAME_LENGTH);
    for (const unset of [null, undefined, '', '   ', 'Player', ' Player ']) expect(chosenPlayerName(unset)).toBeNull();
  });

  it('keeps "Player" when somebody picked it on purpose', () => {
    expect(chosenPlayerName('Player', true)).toBe('Player');
    expect(chosenPlayerName('  ', true)).toBeNull();
  });
});
