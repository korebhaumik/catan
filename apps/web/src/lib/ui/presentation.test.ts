import { expect, it } from 'vitest';
import type { GameEvent } from '@catan/game-engine';
import { developmentFromEvent } from './presentation';

it('reveals a purchased development card only to the buyer', () => {
  const purchase: GameEvent = {
    seq: 1,
    type: 'devCardBought',
    playerId: 'buyer',
    message: 'A development card was bought',
    data: { type: 'victoryPoint' },
  };
  expect(developmentFromEvent(purchase, 'buyer')).toBe('victoryPoint');
  expect(developmentFromEvent(purchase, 'other-player')).toBeUndefined();
  expect(developmentFromEvent({ ...purchase, data: {} }, 'buyer')).toBeUndefined();
});
