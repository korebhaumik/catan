import { expect, test } from '@playwright/test';

for (const width of [1440, 320]) {
  test(`homepage scenes keep the setup usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const picker = page.getByRole('combobox', { name: 'Homepage scene' });
    const start = page.getByRole('button', { name: 'Start local game' });
    const online = page.getByRole('link', { name: /Play online/ });
    const scene = page.locator('svg.scene');
    await expect(start).toBeEnabled();
    await expect(picker).toHaveValue('archipelago');
    await expect(scene).toHaveAttribute('aria-hidden', 'true');
    await expect(scene.locator('.clouds')).toHaveCSS('animation-name', 'none');

    const startPosition = await start.boundingBox();
    const scenes = new Set<string | null>();
    await picker.focus();
    for (const choice of ['archipelago', 'fjord', 'coast']) {
      await picker.selectOption(choice);
      scenes.add(await scene.locator(':scope > path').first().getAttribute('d'));
      await expect(picker).toBeFocused();
      await expect(start).toBeVisible();
      await expect(online).toBeVisible();
      expect(await start.boundingBox()).toEqual(startPosition);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    expect(scenes.size).toBe(3);

    await online.click();
    await expect(page).toHaveURL(/\/online/);
    await page.goBack();
    await picker.selectOption('fjord');
    await start.click();
    await expect(page.getByRole('group', { name: 'Catan board' })).toBeVisible();
  });
}
