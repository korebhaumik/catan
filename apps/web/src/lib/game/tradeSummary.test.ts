import { describe, expect, it } from 'vitest';
import { nextOpenTrade } from './tradeSummary';

const shut = { id: null, chosen: false };

describe('which open trade shows its details', () => {
  it('opens a lone offer and folds it once another offer joins', () => {
    const lone = nextOpenTrade(shut, ['a'], [], []);
    expect(lone).toEqual({ id: 'a', chosen: false });
    expect(nextOpenTrade(lone, ['a', 'b'], [], []).id).toBeNull();
  });

  it('opens an offer that starts to need the viewer', () => {
    expect(nextOpenTrade(shut, ['a', 'b'], ['b'], []).id).toBe('b');
    // Even after the viewer folded everything.
    expect(nextOpenTrade({ id: null, chosen: true }, ['a', 'b'], ['b'], []).id).toBe('b');
  });

  it('never swaps an offer the viewer is acting on', () => {
    expect(nextOpenTrade({ id: 'b', chosen: false }, ['a', 'b'], ['a', 'b'], ['b']).id).toBe('b');
  });

  it('keeps what the viewer opened or folded', () => {
    expect(nextOpenTrade({ id: 'a', chosen: true }, ['a', 'b'], [], []).id).toBe('a');
    expect(nextOpenTrade({ id: null, chosen: true }, ['a'], ['a'], ['a']).id).toBeNull();
  });

  it('moves to the next offer that needs the viewer when the open one ends', () => {
    expect(nextOpenTrade({ id: 'a', chosen: true }, ['b', 'c'], ['c'], ['a', 'c']).id).toBe('c');
  });
});
