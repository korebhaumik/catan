import { expect, test } from '@playwright/test';

const scenes = ['archipelago', 'golden-fields', 'timber-creek', 'shepherds-vale', 'snowbound-peaks', 'clay-canyon'];

for (const width of [1440, 1000]) {
  test(`the hero matches the setup and stays the same size into multiplayer at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let connect: (() => void) | undefined;
    await page.routeWebSocket('**/ws', (route) => { connect = () => { route.connectToServer(); }; });
    await page.goto('/');
    const hero = page.getByRole('region', { name: 'Welcome to Catan' });
    const panel = page.locator('.setup-panel');
    const home = await hero.boundingBox();
    expect((await panel.boundingBox())?.height).toBe(home?.height);
    expect(await hero.evaluate((element) => (element as HTMLElement).offsetHeight)).toBe(width === 1440 ? 584 : 624);
    await page.getByRole('link', { name: /Play online/ }).click();
    await expect(page.getByRole('status')).toHaveText('Connecting…');
    const connecting = await hero.boundingBox();
    const pendingPanel = await panel.boundingBox();
    expect(pendingPanel?.height).toBe(home?.height);
    await expect.poll(() => Boolean(connect)).toBe(true);
    connect!();
    await expect(page.getByRole('button', { name: 'Create room' })).toBeEnabled();
    const connected = await hero.boundingBox();
    expect({ connecting, connected }).toEqual({ connecting: home, connected: home });
    expect(await panel.boundingBox()).toEqual(pendingPanel);
    const local = (await page.getByRole('link', { name: 'Play locally' }).boundingBox())!;
    expect(local.y + local.height).toBeLessThan(pendingPanel!.y + pendingPanel!.height - 6);
  });
}

for (const scale of ['standard', 'large', 'extra-large']) {
  test(`the hero keeps its size into multiplayer with ${scale} text`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('catan.ui', JSON.stringify({ scale: value })), scale);
    const height = async (path: string) => {
      await page.goto(path);
      await expect(page.locator(`[data-scale="${scale}"]`)).toHaveCount(1);
      const [hero, panel] = await Promise.all(['.hero', '.setup-panel'].map((selector) =>
        page.locator(selector).evaluate((element) => (element as HTMLElement).offsetHeight)));
      expect(panel).toBe(hero);
      return hero;
    };
    for (const width of [1440, 1150, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await height('/online')).toBe(await height('/'));
    }
  });
}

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
      const motion = scene.locator('.scene-motion');
      await expect(motion).toBeVisible();
      const frame = (await scene.boundingBox())!;
      const sprite = (await art.boundingBox())!;
      expect(sprite.width).toBeGreaterThanOrEqual(frame.width - 1);
      expect(sprite.height).toBeGreaterThanOrEqual(frame.height - 1);
      expect(await motion.boundingBox()).toEqual(sprite);
      await expect(start).toBeFocused();
      await expect(start).toBeVisible();
      await expect(online).toBeVisible();
      expect(await start.boundingBox()).toEqual(startPosition);
      expect(await hero.boundingBox()).toEqual(heroPosition);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }

    await online.click();
    await expect(page).toHaveURL(/\/online/);
    const hint = page.getByText('Host or join. Reconnect to your seat.', { exact: true });
    await expect(hint).toBeVisible();
    expect(await hint.evaluate((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return text.getClientRects().length;
    })).toBe(1);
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
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
  await page.clock.fastForward(12_000);
  await expect(page.locator('.hero-coordinate')).toHaveText('02 · Golden Fields');
  await expect(art).toHaveAttribute('src', /archipelago.*\.png/);
  const particle = page.locator('.scene .particle').first();
  await expect(particle).toHaveCSS('animation-name', /glint$/);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: 'Reduce motion' }).check();
  await expect(particle).toHaveCSS('animation-name', 'none');
  await expect(particle).toHaveCSS('opacity', '0');
  await expect(page.locator('.ocean-current')).toHaveCSS('opacity', '0');
  await page.clock.fastForward(24_000);
  await expect(page.locator('.hero-coordinate')).toHaveText('02 · Golden Fields');
});

test('ocean and wheat rotate automatically and respect reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('.hero-coordinate')).toHaveText('01 · The Catan Archipelago');
  await expect(page.getByRole('button', { name: /pause|resume/i })).toHaveCount(0);
  const ocean = page.locator('.ocean-current');
  await expect(ocean).toHaveCSS('opacity', '0.55');
  await expect(page.locator('.scene img')).toHaveCSS('transform', 'none');
  await expect(page.locator('.scene-motion image')).toHaveCount(0);
  await page.clock.fastForward(12_000);
  await expect(page.locator('.hero-coordinate')).toHaveText('02 · Golden Fields');
  const wheat = page.locator('.wheat-sway').first();
  await expect(wheat).toHaveCSS('opacity', '0.8');
  await expect(wheat).toHaveCSS('animation-play-state', 'running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(wheat).toHaveCSS('opacity', '0');
  await page.clock.fastForward(24_000);
  await expect(page.locator('.hero-coordinate')).toHaveText('02 · Golden Fields');
});

test('each homepage scene animates its pixel details while the backdrop stays still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const art = page.locator('.scene img');
  const firstParticle = page.locator('.scene .particle').first();
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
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

test('the multiplayer artwork rotates before and after creating a room', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/online');
  const create = page.getByRole('button', { name: 'Create room' });
  const caption = page.locator('.hero-coordinate');
  await expect(create).toBeEnabled();
  await expect(caption).toHaveText('01 · The Catan Archipelago');
  await expect(page.getByRole('button', { name: /pause|resume/i })).toHaveCount(0);
  await page.clock.fastForward(12_000);
  await expect(caption).toHaveText('02 · Golden Fields');
  await create.click();
  await expect(page.getByRole('heading', { name: 'Assemble your crew' })).toBeVisible();
  await expect(caption).toHaveText('02 · Golden Fields');
  await expect(page.getByRole('button', { name: /pause|resume/i })).toHaveCount(0);
  await page.clock.fastForward(12_000);
  await expect(caption).toHaveText('03 · Timber Creek');
});

test('the homepage remains usable if the default scene cannot load', async ({ page }) => {
  await page.clock.install();
  await page.route(/archipelago\.png/, (route) =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue());
  await page.goto('/');
  await expect(page.locator('.scene img')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
  await page.clock.fastForward(12_000);
  await expect(page.locator('.scene img')).toHaveAttribute('src', /golden-fields.*\.png/);
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
});
