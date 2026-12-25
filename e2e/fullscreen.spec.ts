import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

for (const [width, height] of [[1440, 900], [1280, 720], [390, 844], [844, 390]] as const) {
  test(`the map fills a ${width}×${height} window and stays clear of the floating controls`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await serveGame(page, fixtureGame());
    await expect(page.getByRole('button', { name: 'End turn' })).toBeInViewport({ ratio: 1 });
    const map = (await page.locator('svg[aria-label="Catan board"]').boundingBox())!;
    expect(map.width).toBeGreaterThanOrEqual(width - 1);
    expect(map.height).toBeGreaterThanOrEqual(height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight
      && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Every tile's centre belongs to the map, not to a panel lying over it.
    await expect.poll(() => page.locator('[data-anchor^="hex:"]').evaluateAll((tiles) => tiles.filter((tile) => {
      const { x, y, width: w, height: h } = tile.getBoundingClientRect();
      return !document.elementFromPoint(x + w / 2, y + h / 2)?.closest('svg[aria-label="Catan board"]');
    }).length)).toBe(0);
  });
}
