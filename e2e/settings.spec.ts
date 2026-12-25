import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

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
  test(`settings fit at ${width}px with extra large text`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('catan.ui', JSON.stringify({ scale: 'extra-large' })));
    await page.setViewportSize({ width, height: 700 });
    await serveGame(page, fixtureGame());
    await page.getByRole('button', { name: 'Settings' }).click();
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await expect(settings.getByLabel('Interface scale')).toHaveValue('extra-large');
    expect(await settings.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  });
}
