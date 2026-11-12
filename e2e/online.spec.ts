import { expect, test, type Page } from '@playwright/test';

test('a five-player room lists all seats and reconnects on mobile', async ({ page: host, browser }) => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const guest = await mobile.newPage();
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: '5 players' }).click();
    await host.getByRole('button', { name: 'Create room' }).click();
    await expect(host.getByText('Players · 1/5')).toBeVisible();
    const code = await host.locator('.room-code').innerText();
    await guest.goto(`/online?name=Guest&room=${code}`);
    await guest.getByRole('button', { name: /teal pieces/ }).click();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(guest.getByText('Players · 2/5')).toBeVisible();
    await expect(guest.getByRole('listitem')).toHaveCount(5);
    await host.getByRole('button', { name: 'Board & bot options' }).click();
    const options = host.getByRole('dialog', { name: 'Board & bot options' });
    await options.getByLabel('Board map').selectOption('peninsula');
    await options.getByRole('button', { name: 'Save options' }).click();
    await expect(guest.getByText(/Peninsula map/)).toBeVisible();
    const start = host.getByRole('button', { name: 'Start game' });
    for (const count of [3, 4, 5]) {
      await expect(start).toBeDisabled();
      await host.getByRole('button', { name: 'Add bot' }).click();
      await expect(guest.getByText(`Players · ${count}/5`)).toBeVisible();
    }
    await start.click();
    await expect(guest.locator('.hex-tile')).toHaveCount(30);
    await expect(host.locator('.hex-tile')).toHaveCount(30);
    const layout = (page: Page) => page.locator('.hex-tile').evaluateAll((tiles) =>
      tiles.map((tile) => [tile.getAttribute('transform'), tile.querySelector('title')?.textContent]));
    expect(await layout(guest)).toEqual(await layout(host));
    await expect(host.getByRole('complementary', { name: 'Settlers' }).getByRole('article')).toHaveCount(5);
    await guest.reload();
    await expect(guest.getByText(`Room ${code}`)).toBeVisible();
    await guest.getByRole('button', { name: 'Settlers', exact: true }).click();
    const rail = guest.getByRole('dialog', { name: 'Settlers' });
    await expect(rail.getByRole('article')).toHaveCount(5);
    await expect(rail.getByRole('article').filter({ hasText: 'Guest' })).toContainText('You');
  } finally {
    await mobile.close();
  }
});

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function clickBoardAction(page: Page): Promise<boolean> {
  const action = page.locator('svg [role=button]').first();
  if ((await action.count()) === 0) return false;
  await action.dispatchEvent('click');
  await page.waitForTimeout(300);
  return true;
}

async function finishOnlineSetup(host: Page, guest: Page): Promise<void> {
  for (let round = 0; round < 60; round += 1) {
    const hostText = await host.locator('body').innerText();
    if (hostText.includes('Roll dice')) return;
    if (
      hostText.includes('Place your starting settlement') ||
      hostText.includes('Place a road connected')
    ) {
      await clickBoardAction(host);
    }
    const guestText = await guest.locator('body').innerText();
    if (
      guestText.includes('Place your starting settlement') ||
      guestText.includes('Place a road connected')
    ) {
      await clickBoardAction(guest);
    }
    await host.waitForTimeout(300);
  }
  throw new Error('Online setup did not reach the host turn');
}

async function takeTurn(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Roll dice' }).click();
  await page.waitForTimeout(700);

  if ((await page.locator('body').innerText()).includes('Move the robber')) {
    await clickBoardAction(page);
    if ((await page.locator('body').innerText()).includes('Choose a player to rob')) {
      await page.locator('.fixed .btn').first().click();
      await page.waitForTimeout(400);
    }
  }

  const endTurn = page.getByRole('button', { name: 'End turn' });
  if ((await endTurn.count()) > 0) {
    await endTurn.click();
    await page.waitForTimeout(500);
  }
}

test('two players complete an online game turn and the host reconnects', async ({ browser }) => {
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const guestContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const errors = [...watchErrors(host), ...watchErrors(guest)];

  try {
    await host.goto('/online?name=Host');
    await expect(host.getByRole('button', { name: 'Create room' })).toBeEnabled();
    await host.getByRole('button', { name: 'Create room' }).click();
    await expect(host.getByText('Players · 1/4')).toBeVisible();
    const roomCode = (await host.locator('.text-4xl').first().innerText()).trim();
    expect(roomCode).toMatch(/^[A-Z2-9]{5}$/);

    await guest.goto(`/online?name=Guest&room=${roomCode}`);
    await expect(guest.getByLabel('Room code')).toHaveValue(roomCode);
    await guest.getByRole('button', { name: /purple pieces/ }).click();
    await expect(guest.getByRole('button', { name: 'Join', exact: true })).toBeEnabled();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(guest.getByText('Players · 2/4')).toBeVisible();
    await expect(host.getByText('Players · 2/4')).toBeVisible();
    await expect(host.getByRole('listitem').filter({ hasText: 'Guest' })).toHaveAttribute('style', /--player-purple/);

    await host.getByRole('button', { name: 'Add bot' }).click();
    await expect(host.getByText('Players · 3/4')).toBeVisible();
    await expect(guest.getByText('Players · 3/4')).toBeVisible();

    await expect(guest.getByRole('button', { name: 'Board & bot options' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Board & bot options' }).click();
    const options = host.getByRole('dialog', { name: 'Board & bot options' });
    await options.getByLabel('Victory points to win').fill('12');
    await options.getByLabel('Turn limit (seconds)').fill('120');
    await options.getByLabel('World seed (optional)').fill('online-island');
    await options.getByLabel('Board map').selectOption('lagoon');
    await options.getByLabel('Bot 1 name').fill('Sage');
    await options.getByLabel('Hide bank card counts').uncheck();
    await options.getByRole('button', { name: 'Save options' }).click();
    await expect(guest.getByText('First to 12 VP · 120s per turn · Bank counts visible')).toBeVisible();
    await expect(guest.getByText(/Lagoon map/)).toBeVisible();
    await expect(guest.getByRole('listitem').filter({ hasText: 'Sage' })).toBeVisible();

    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.locator('.hex-tile')).toHaveCount(24);
    await expect(guest.locator('.hex-tile')).toHaveCount(24);
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();
    await expect(guest.getByText('FIRST TO 12 VP')).toBeVisible();
    await expect(guest.getByRole('timer')).toHaveCount(0);
    await guest.setViewportSize({ width: 390, height: 844 });
    await guest.getByRole('button', { name: 'Log & build costs' }).click();
    const desk = guest.getByRole('dialog', { name: 'Captain’s desk' });
    await expect(desk.getByRole('region', { name: 'Bank inventory' }).locator('dd')).toHaveText(['19', '19', '19', '19', '19', '25']);
    await desk.getByRole('button', { name: 'Close dialog' }).click();
    await guest.setViewportSize({ width: 1440, height: 1100 });
    await guest.getByRole('button', { name: 'Trade', exact: true }).click();
    const trade = guest.getByRole('dialog', { name: 'Trade harbor' });
    await trade.getByRole('button', { name: 'Bank & ports' }).click();
    await expect(trade.getByRole('button', { name: 'Lumber: 19', exact: true })).toBeVisible();
    await trade.getByRole('button', { name: 'Close dialog' }).click();

    await finishOnlineSetup(host, guest);
    await expect(host.getByRole('timer')).toBeVisible();
    await expect(guest.getByRole('timer')).toBeVisible();
    await takeTurn(host);
    await expect(guest.getByRole('button', { name: 'Roll dice' })).toBeVisible();
    await takeTurn(guest);
    await expect(host.getByRole('button', { name: 'Roll dice' })).toBeVisible({ timeout: 25_000 });

    await host.reload();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();

    expect(errors).toEqual([]);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
