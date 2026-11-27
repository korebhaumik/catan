import { expect, it } from 'vitest';
import { awardRace } from './awardRace';

it('counts toward the minimum while an award is unclaimed', () => {
  expect(awardRace(2, null, 5)).toEqual({ mine: 2, target: 5, held: false, note: '3 to claim' });
});

it('needs one more than the holder to take an award', () => {
  expect(awardRace(4, { name: 'Ada', value: 6, isViewer: false }, 5))
    .toEqual({ mine: 4, target: 7, held: false, note: 'Ada has 6 · 3 to take' });
});

it('shows a full meter for the viewer who holds the award', () => {
  expect(awardRace(3, { name: 'You', value: 3, isViewer: true }, 3))
    .toEqual({ mine: 3, target: 3, held: true, note: 'Yours · +2 VP' });
});
