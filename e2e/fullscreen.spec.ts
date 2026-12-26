import { expect, test } from '@playwright/test';
import { applyCommand, nextInt, type GameState } from '../packages/game-engine/src/index';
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

for (const [width, height, scale] of [[1227, 727, 'compact'], [1364, 807, 'standard'], [1440, 900, 'compact']] as const) {
  test(`the hand and actions share one row at ${width}px and ${scale} scale`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((value) => localStorage.setItem('catan.ui', JSON.stringify({ scale: value })), scale);
    await serveGame(page, fixtureGame());
    const hand = (await page.getByRole('region', { name: 'Your hand' }).boundingBox())!;
    const endTurn = (await page.getByRole('button', { name: 'End turn' }).boundingBox())!;
    expect(endTurn.x).toBeGreaterThan(hand.x + hand.width);
    expect(endTurn.y + endTurn.height).toBeGreaterThan(hand.y);
  });
}

function rolledForest(): { before: GameState; after: GameState } {
  const before = fixtureGame();
  const hex = Object.values(before.board.hexes).find(({ terrain }) => terrain === 'forest')!;
  for (const other of Object.values(before.board.hexes)) if (other.token === 2) other.token = 3;
  hex.token = 2;
  const vertex = Object.values(before.board.vertices).find(({ hexes }) => hexes.includes(hex.id))!;
  before.board.buildings[vertex.id] = { playerId: 'human', kind: 'city' };
  before.seq = 1;
  before.turn.hasRolled = false;
  before.phase = { kind: 'turn', ...before.turn };
  for (let value = 1; ; value++) {
    const rng = { value };
    if (nextInt(rng, 6) === 0 && nextInt(rng, 6) === 0) { before.rng.value = value; break; }
  }
  const result = applyCommand(before, 'human', { type: 'rollDice' });
  if (!result.ok) throw new Error(result.error.message);
  return { before, after: result.state };
}

test('earned cards fly from the tile and are counted when they land', async ({ page }) => {
  await page.clock.install();
  const { before, after } = rolledForest();
  const game = await serveGame(page, before);
  await expect(page.getByRole('img', { name: 'Lumber: 0', exact: true })).toBeVisible();
  await page.clock.pauseAt(Date.now() + 60_000);
  game.update(after);
  await expect(page.locator('.flight')).toHaveCount(2);
  await expect(page.locator('.hand')).toContainText('Lumber');
  await page.clock.runFor(4_000);
  await expect(page.locator('.flight')).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Lumber: 2', exact: true })).toBeVisible();
});

test('reduced motion counts earned cards at once with nothing in flight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { before, after } = rolledForest();
  const game = await serveGame(page, before);
  await expect(page.getByRole('img', { name: 'Lumber: 0', exact: true })).toBeVisible();
  game.update(after);
  await expect(page.getByRole('img', { name: 'Lumber: 2', exact: true })).toBeVisible();
  await expect(page.locator('.flight')).toHaveCount(0);
});

test('port signs show the card they trade and stay readable on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGame(page, fixtureGame());
  const board = page.getByRole('group', { name: 'Catan board' });
  for (const resource of ['Lumber', 'Brick', 'Wool', 'Grain', 'Ore']) {
    const port = board.getByRole('img', { name: `2:1 ${resource} port` });
    await expect(port).toHaveCount(1);
    await expect(port.locator('image')).toHaveAttribute('href', new RegExp(resource.toLowerCase()));
    await expect(port.locator('.sign > title')).toHaveText(`Trade 2 ${resource} for any 1 card · Unclaimed`);
    expect((await port.locator('.sign').boundingBox())!.width).toBeGreaterThan(20);
  }
  const any = board.getByRole('img', { name: '3:1 Any resource port' });
  await expect(any).toHaveCount(4);
  await expect(any.locator('image')).toHaveCount(0);
});

test.describe('phone nameplate', () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const scale of ['compact', 'extra-large']) {
    test(`matches the buttons beside it and holds its text at ${scale} scale`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('catan.ui', JSON.stringify({ scale: value })), scale);
      await page.goto('/play?name=Player&seed=nameplate');
      const plate = page.locator('.lead');
      const button = page.locator('.header-icons .btn').first();
      await expect(plate).toContainText('Setup / Round 1');
      for (const [width, height] of [[320, 700], [390, 844], [844, 390]] as const) {
        await page.setViewportSize({ width, height });
        await expect.poll(async () => {
          const [a, b] = [(await plate.boundingBox())!, (await button.boundingBox())!];
          return Math.max(Math.abs(a.height - b.height), Math.abs(a.y - b.y));
        }).toBeLessThanOrEqual(1.5);
        const spill = await plate.evaluate((node) => {
          const range = document.createRange();
          range.selectNodeContents(node.querySelector('.chip-accent')!);
          const text = range.getBoundingClientRect(), box = node.getBoundingClientRect();
          return Math.max(text.right - box.right, box.top - text.top, text.bottom - box.bottom);
        });
        expect(spill).toBeLessThanOrEqual(0);
      }
    });
  }
});
