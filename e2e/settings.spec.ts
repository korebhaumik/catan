import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

test('settings open from the pause screen and return to it', async ({ page }) => {
  const game = await serveGame(page, fixtureGame());
  await expect(page.getByRole('button', { name: 'Settings' })).toBeEnabled();
  game.updatePause({ paused: true, remainingTurnMs: 58_000, vote: { count: 1, required: 2, voted: false } });
  const paused = page.getByRole('dialog', { name: 'Game paused' });
  await expect(paused.getByRole('button', { name: 'Vote to resume' })).toBeFocused();
  const open = paused.getByRole('button', { name: 'Settings' });
  await open.click();

  const settings = page.getByRole('dialog', { name: 'Settings' });
  const close = await settings.getByRole('button', { name: 'Close dialog' }).boundingBox();
  expect(Math.abs(close!.width - close!.height)).toBeLessThanOrEqual(1);
  await settings.getByRole('checkbox', { name: 'Reduce motion', exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(paused).toBeVisible();
  await expect(open).toBeFocused();
  await expect(page.locator('[data-motion="reduced"]')).toHaveCount(1);
});

test('releasing the volume slider plays a sample and muting disables sound options', async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    Object.assign(window, { tones: 0 });
    OscillatorNode.prototype.start = function (...args) {
      (window as unknown as { tones: number }).tones += 1;
      return start.apply(this, args);
    };
  });
  const tones = () => page.evaluate(() => (window as unknown as { tones: number }).tones);
  await serveGame(page, fixtureGame());
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const volume = settings.getByRole('slider', { name: 'Volume' });
  const before = await tones();
  await volume.press('ArrowRight');
  await expect(settings.getByText('66%')).toBeVisible();
  await expect.poll(tones).toBeGreaterThan(before);
  await settings.getByRole('checkbox', { name: 'Game audio' }).uncheck();
  await expect(volume).toBeDisabled();
  await expect(settings.getByRole('checkbox', { name: 'Harbor ambience', exact: true })).toBeDisabled();
});

for (const width of [1440, 320]) {
  test(`settings and pause fit at ${width}px with extra large text`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('catan.ui', JSON.stringify({ scale: 'extra-large' })));
    await page.setViewportSize({ width, height: 700 });
    const game = await serveGame(page, fixtureGame());
    await page.getByRole('button', { name: 'Settings' }).click();
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await expect(settings.getByLabel('Interface scale')).toHaveValue('extra-large');
    expect(await settings.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await settings.getByRole('button', { name: 'Close dialog' }).click();
    game.updatePause({ paused: true, remainingTurnMs: 58_000, vote: { count: 0, required: 3, voted: false } });
    const paused = page.getByRole('dialog', { name: 'Game paused' });
    await expect(paused.getByRole('timer')).toHaveText('0:58');
    expect(await paused.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  });
}
