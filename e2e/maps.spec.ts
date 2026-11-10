import { expect, test } from '@playwright/test';

for (const [id, name, tileCount] of [
  ['lagoon', 'Lagoon', 24],
  ['long-coast', 'Long Coast', 20],
  ['peninsula', 'Peninsula', 25],
  ['highlands', 'Highlands', 24],
] as const) {
  for (const [seats, width] of [[4, 1440], [4, 390], [6, 1440], [6, 390]] as const) {
    test(`${name} fits and completes ${seats}-player setup at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.clock.install();
      await page.goto('/');
      await page.getByRole('button', { name: `${seats} players`, exact: true }).click();
      await page.getByRole('button', { name: 'Board & bot options' }).click();
      const options = page.getByRole('dialog', { name: 'Board & bot options' });
      const maps = options.getByLabel('Board map');
      await expect(maps.locator(`option[value="${id}"]`)).toHaveText(`${name} · 3–6 players`);
      await expect(maps.locator(`option[value="${seats === 6 ? 'classic' : 'expanded'}"]`)).toBeDisabled();
      await maps.selectOption(id);
      await options.getByLabel('World seed (optional)').fill('island-test');
      await options.getByRole('button', { name: 'Save options' }).click();
      await expect(page.getByText(`${name} map · First to 10 victory points.`)).toBeVisible();
      await page.getByRole('button', { name: 'Start local game' }).click();

      const board = page.getByRole('group', { name: 'Catan board' });
      await expect(page.getByText(`${name.toUpperCase()} · ${seats} SETTLERS`)).toBeVisible();
      await expect(board.locator('.hex-tile')).toHaveCount(seats === 6 ? 30 : tileCount);
      await expect(board.getByRole('img', { name: /port$/ })).toHaveCount(seats === 6 ? 11 : 9);
      await expect.poll(() => board.evaluate((svg) => {
        const bounds = svg.getBoundingClientRect();
        return Array.from(svg.querySelectorAll('.hex-tile, .harbor')).every((shape) => {
          const rect = shape.getBoundingClientRect();
          return rect.left >= bounds.left && rect.right <= bounds.right &&
            rect.top >= bounds.top && rect.bottom <= bounds.bottom;
        });
      })).toBe(true);

      for (let round = 0; round < 2; round += 1) {
        await board.getByRole('button', { name: /Place settlement at/ }).first().dispatchEvent('click');
        await board.getByRole('button', { name: /Build road at/ }).first().dispatchEvent('click');
        if (round === 0) await page.clock.runFor((seats - 1) * 4 * 420 + 300);
      }
      await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible();
    });
  }
}

test('an incompatible local map link returns to setup', async ({ page }) => {
  await page.goto('/play?players=6&map=classic');
  await expect(page.getByRole('alert')).toHaveText('This map is unavailable for the selected player count.');
  await page.getByRole('link', { name: 'Back to game setup' }).click();
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
});
