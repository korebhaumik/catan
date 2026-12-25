import { describe, expect, it } from 'vitest';
import { BOARD_RADIUS, boardDimensions, boardViewBox, constrainPan, safeCenter, zoomAt } from './viewport';

describe('board viewport geometry', () => {
  it('fits the classic board and expands symmetrically for larger maps', () => {
    expect(BOARD_RADIUS).toBe(62);
    expect(boardDimensions([{ x: -4, y: -4 }, { x: 4, y: 4 }])).toEqual({ width: 724, height: 660 });
    expect(boardDimensions([{ x: -6, y: -5 }, { x: 6, y: 5 }])).toEqual({ width: 930, height: 784 });
  });

  it('uses the board bounds before the viewport has a measurable size', () => {
    expect(boardViewBox({ width: 800, height: 600 }, undefined, 1, { x: 0, y: 0 })).toBe('-400 -300 800 600');
    expect(boardViewBox({ width: 800, height: 600 }, { width: 0, height: 600 }, 1, { x: 0, y: 0 })).toBe('-400 -300 800 600');
  });

  it.each([
    { viewport: { width: 400, height: 600 }, expected: '-400 -600 800 1200' },
    { viewport: { width: 1200, height: 600 }, expected: '-600 -300 1200 600' },
  ])('preserves proportions in a $viewport.width by $viewport.height viewport', ({ viewport, expected }) => {
    expect(boardViewBox({ width: 800, height: 600 }, viewport, 1, { x: 0, y: 0 })).toBe(expected);
  });

  it('fits and centres the board in the area floating UI leaves free', () => {
    const insets = { top: 100, right: 0, bottom: 200, left: 0 };
    expect(safeCenter(insets)).toEqual({ x: 0, y: -50 });
    // 600 of 900 pixels stay free, so the 600-unit board renders at 1:1 and its centre sits 50 pixels high.
    expect(boardViewBox({ width: 800, height: 600 }, { width: 1200, height: 900 }, 1, { x: 0, y: 0 }, insets)).toBe('-600 -400 1200 900');
  });

  it('keeps the board readable when floating UI covers almost everything', () => {
    const insets = { top: 300, right: 0, bottom: 300, left: 0 };
    expect(boardViewBox({ width: 600, height: 600 }, { width: 600, height: 600 }, 1, { x: 0, y: 0 }, insets)).toBe('-900 -900 1800 1800');
  });

  it('converts screen-space pan at the current zoom', () => {
    expect(boardViewBox({ width: 800, height: 600 }, { width: 400, height: 300 }, 2, { x: 40, y: -20 })).toBe('-240 -130 400 300');
  });

  it('keeps the zoom anchor fixed and clamps the supported range', () => {
    expect(zoomAt(1, 2, { x: 20, y: 10 }, { x: 100, y: 50 })).toEqual({ zoom: 2, pan: { x: -60, y: -30 } });
    expect(zoomAt(1, 10, { x: 0, y: 0 }, { x: 0, y: 0 }).zoom).toBe(3.5);
    expect(zoomAt(2, .5, { x: 20, y: 10 }, { x: 0, y: 0 })).toEqual({ zoom: 1, pan: { x: 10, y: 5 } });
  });

  it('bounds panning by viewport size and zoom', () => {
    expect(constrainPan({ x: 1000, y: -1000 }, { width: 400, height: 300 }, 2)).toEqual({ x: 384, y: -288 });
    expect(constrainPan({ x: 10, y: 20 }, { width: 400, height: 300 }, 1)).toEqual({ x: 10, y: 20 });
  });
});
