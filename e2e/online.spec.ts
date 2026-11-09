import { expect, test, type Page } from '@playwright/test';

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

    await guest.goto('/online?name=Guest');
    await guest.getByLabel('Room code').fill(roomCode);
    await expect(guest.getByRole('button', { name: 'Join', exact: true })).toBeEnabled();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(guest.getByText('Players · 2/4')).toBeVisible();
    await expect(host.getByText('Players · 2/4')).toBeVisible();

    await host.getByRole('button', { name: 'Add bot' }).click();
    await expect(host.getByText('Players · 3/4')).toBeVisible();
    await expect(guest.getByText('Players · 3/4')).toBeVisible();

    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();

    await finishOnlineSetup(host, guest);
    await takeTurn(host);
    await expect(guest.getByRole('button', { name: 'Roll dice' })).toBeVisible();
    await takeTurn(guest);
    await expect(host.getByRole('button', { name: 'Roll dice' })).toBeVisible();

    await host.reload();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();

    expect(errors).toEqual([]);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
