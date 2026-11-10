import { expect, test } from '@playwright/test';

const scenes = ['archipelago', 'golden-fields', 'timber-creek', 'shepherds-vale', 'snowbound-peaks', 'clay-canyon'];

for (const width of [1440, 320]) {
  test(`homepage scenes keep the setup usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.install();
    await page.goto('/');

    const start = page.getByRole('button', { name: 'Start local game' });
    const online = page.getByRole('link', { name: /Play online/ });
    const scene = page.locator('.scene');
    const art = scene.locator('img');
    await expect(start).toBeEnabled();
    await expect(scene).toHaveAttribute('aria-hidden', 'true');

    const startPosition = await start.boundingBox();
    const hero = page.getByRole('region', { name: 'Welcome to Catan' });
    const heroPosition = await hero.boundingBox();
    await start.focus();
    for (const choice of scenes) {
      if (choice !== 'archipelago') await page.clock.fastForward(12_000);
      await expect(art).toHaveAttribute('src', new RegExp(`${choice}.*\\.png`));
      await expect.poll(() => art.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]))
        .toEqual([1024, 572]);
      await expect(art).toHaveCSS('image-rendering', 'pixelated');
      await expect(start).toBeFocused();
      await expect(start).toBeVisible();
      await expect(online).toBeVisible();
      expect(await start.boundingBox()).toEqual(startPosition);
      expect(await hero.boundingBox()).toEqual(heroPosition);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }

    await online.click();
    await expect(page).toHaveURL(/\/online/);
    await expect(page.locator('.ocean-current')).toHaveCSS('animation-name', /current$/);
    await page.goBack();
    await start.click();
    await expect(page.getByRole('group', { name: 'Catan board' })).toBeVisible();
    const waves = page.locator('.board-svg .waves');
    await expect(waves).toHaveCount(3);
    await expect(waves.first()).toHaveCSS('animation-name', /tide$/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(waves.first()).toHaveCSS('animation-name', 'none');
  });
}

test('a failed scene falls back to the new Archipelago and honors the in-app motion setting', async ({ page }) => {
  await page.clock.install();
  await page.route(/golden-fields\.png/, (route) =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue());
  await page.goto('/');
  const art = page.locator('.scene img');
  await expect(page.getByRole('button', { name: 'Pause background motion' })).toBeEnabled();
  await page.clock.fastForward(12_000);
  await expect(page.getByText('Golden Fields', { exact: true })).toBeVisible();
  await expect(art).toHaveAttribute('src', /archipelago.*\.png/);
  const particle = page.locator('.scene .particle').first();
  await expect(particle).toHaveCSS('animation-name', /glint$/);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: 'Reduce motion' }).check();
  await expect(particle).toHaveCSS('animation-name', 'none');
  await expect(particle).toHaveCSS('opacity', '0');
  await expect(page.locator('.ocean-current')).toHaveCSS('opacity', '0');
  await page.clock.fastForward(24_000);
  await expect(page.getByText('Golden Fields', { exact: true })).toBeVisible();
});

test('ocean and wheat move visibly, and the pause control stops the rotation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const pause = page.getByRole('button', { name: 'Pause background motion' });
  const ocean = page.locator('.ocean-current');
  await expect(ocean).toHaveCSS('opacity', '0.55');
  await expect(page.locator('.scene img')).toHaveCSS('transform', 'none');
  await expect(page.locator('.scene-motion image')).toHaveCount(0);
  await pause.click();
  await expect(ocean).toHaveCSS('animation-play-state', 'paused');
  await page.clock.fastForward(24_000);
  await expect(page.getByText('Catan Archipelago', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume background motion' }).click();
  await expect(ocean).toHaveCSS('animation-play-state', 'running');
  await page.clock.fastForward(12_000);
  await expect(page.getByText('Golden Fields', { exact: true })).toBeVisible();
  const wheat = page.locator('.wheat-sway').first();
  await expect(wheat).toHaveCSS('opacity', '0.8');
  await expect(wheat).toHaveCSS('animation-play-state', 'running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(wheat).toHaveCSS('opacity', '0');
  await expect(pause).toHaveCount(0);
  await page.clock.fastForward(24_000);
  await expect(page.getByText('Golden Fields', { exact: true })).toBeVisible();
});

test('each homepage scene animates its pixel details while the backdrop stays still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const art = page.locator('.scene img');
  const firstParticle = page.locator('.scene .particle').first();
  await expect(page.getByRole('button', { name: 'Pause background motion' })).toBeEnabled();
  for (const choice of scenes) {
    if (choice !== 'archipelago') await page.clock.fastForward(12_000);
    await expect(art).toHaveAttribute('src', new RegExp(`${choice}.*\\.png`));
    await expect(art).toHaveCSS('animation-name', 'none');
    if (['timber-creek', 'shepherds-vale', 'snowbound-peaks'].includes(choice)) {
      await expect(page.locator('.scene-motion .river-current, .scene-motion .water')).toHaveCount(0);
    }
    await expect.poll(() => firstParticle.evaluate((particle) => {
      const animation = particle.getAnimations()[0];
      if (!animation?.effect) return false;
      const duration = Number(animation.effect.getComputedTiming().duration);
      const iterationStart = animation.effect.getTiming().delay + duration;
      animation.pause();
      animation.currentTime = iterationStart;
      const start = getComputedStyle(particle).transform;
      animation.currentTime = iterationStart + duration * .6;
      return getComputedStyle(particle).transform !== start && Number(getComputedStyle(particle).opacity) > 0;
    })).toBe(true);
  }
});

test('the homepage remains usable if the default scene cannot load', async ({ page }) => {
  await page.clock.install();
  await page.route(/archipelago\.png/, (route) =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue());
  await page.goto('/');
  await expect(page.locator('.scene img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pause background motion' })).toBeEnabled();
  await page.clock.fastForward(12_000);
  await expect(page.locator('.scene img')).toHaveAttribute('src', /golden-fields.*\.png/);
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
});
