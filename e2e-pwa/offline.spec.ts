import { expect, test } from '@playwright/test';

test('a clean visit enables offline local games and online room reconnect', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const devtools = await context.newCDPSession(page);
  expect((await devtools.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await devtools.detach();
  const manifestLink = await page.locator('link[rel="manifest"]').getAttribute('href');
  const response = await page.request.get(manifestLink!);
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({
    short_name: 'Catan',
    start_url: './',
    display: 'standalone',
    icons: expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192', purpose: 'any' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'any' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    ]),
  });

  await page.clock.install();
  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('button', { name: 'Start local game' })).toBeEnabled();
  await page.clock.fastForward(12_000);
  const art = page.locator('.scene img');
  await expect(art).toHaveAttribute('src', /golden-fields.*\.png/);
  await expect.poll(() => art.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBe(1024);
  await page.getByRole('button', { name: '6 players' }).click();
  await page.getByRole('button', { name: 'Start local game' }).click();
  const board = page.getByRole('group', { name: 'Catan board' });
  await expect(board.locator('.hex-tile')).toHaveCount(30);
  await board.getByRole('button', { name: /Place settlement at/ }).first().dispatchEvent('click');
  await expect(board.getByRole('button', { name: /Build road at/ }).first()).toBeVisible();
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await expect(board.locator('.hex-tile')).toHaveCount(30);

  await page.getByRole('button', { name: 'Isometric view' }).click();
  await expect(board).toHaveAttribute('data-view', 'isometric');
  await expect(board.locator('.hex-tile')).toHaveCount(30);

  await page.goto('/online?name=OfflineSailor');
  const create = page.getByRole('button', { name: 'Create room' });
  await expect(page.getByRole('status')).toHaveText(/Online play requires an internet connection/);
  await expect(create).toBeDisabled();
  await context.setOffline(false);
  await create.click();
  const roomCode = await page.locator('.room-code').innerText();
  expect(roomCode).toMatch(/^[A-Z2-9]{5}$/);
  const token = await page.evaluate(() => localStorage.getItem('catan.guestToken'));
  expect(token).toBeTruthy();

  await context.setOffline(true);
  await expect(page.getByRole('status')).toHaveText(/Online play requires an internet connection/);
  await expect(page.getByRole('button', { name: 'Add bot' })).toBeDisabled();
  expect((await page.goto(`/online?room=${roomCode}`))?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('status')).toHaveText(/Online play requires an internet connection/);
  await context.setOffline(false);
  await expect(page.locator('.room-code')).toHaveText(roomCode);
  await expect(page.getByText('You are the host')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add bot' })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('catan.guestToken'))).toBe(token);

  const cached = await page.evaluate(async () => {
    const name = (await caches.keys()).find((key) => key.startsWith('catan-shell:'))!;
    const cache = await caches.open(name);
    return {
      urls: (await cache.keys()).map((request) => request.url),
      online: await (await cache.match('/online'))?.text(),
    };
  });
  expect(cached.urls.every((url) => !new URL(url).search)).toBe(true);
  // Normal isometric pictures are stored for offline play. The large detailed ones are not.
  expect(cached.urls.some((url) => /tile-forest-0-day\.[^/]+\.png$/.test(url))).toBe(true);
  expect(cached.urls.filter((url) => url.includes('-sharp'))).toEqual([]);
  expect(cached.online).toBeTruthy();
  expect(cached.online).not.toContain('OfflineSailor');
  expect(cached.online).not.toContain(roomCode);
  expect(cached.online).not.toContain(token);
});
