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

async function finishSetup(page: Page): Promise<void> {
  for (let step = 0; step < 40; step += 1) {
    const text = await page.locator('body').innerText();
    if (text.includes('Roll dice')) return;
    if (
      text.includes('Place your starting settlement') ||
      text.includes('Place a road connected')
    ) {
      await clickBoardAction(page);
    }
    await page.waitForTimeout(350);
  }
  throw new Error('Setup did not reach the first turn');
}

test('local game completes setup, rolls dice and survives the robber flow', async ({ page }) => {
  const errors = watchErrors(page);

  await page.goto('/play?name=Player');
  await expect(page.locator('svg[aria-label="Catan board"]')).toBeVisible();
  await finishSetup(page);

  await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible();
  await page.getByRole('button', { name: 'Roll dice' }).click();
  await page.waitForTimeout(700);

  if ((await page.locator('body').innerText()).includes('Move the robber')) {
    await clickBoardAction(page);
    if ((await page.locator('body').innerText()).includes('Choose a player to rob')) {
      await page.locator('.fixed .btn').first().click();
      await page.waitForTimeout(400);
    }
  }

  await expect(page.locator('svg[aria-label="Catan board"]')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Setting up the board…');
  expect(errors).toEqual([]);
});

test('a timed local game advances on expiry and plays audio for bot rolls and trades', async ({ page }) => {
  const errors = watchErrors(page);
  const time = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await page.addInitScript(() => {
    Math.random = () => 0.25;
    const voices = { tones: 0, bursts: 0, loops: 0 };
    Object.assign(window, { catanTestVoices: voices });
    const startTone = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      startTone.apply(this, args);
      voices.tones++;
    };
    const startBuffer = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      startBuffer.apply(this, args);
      if (this.loop) voices.loops++;
      else voices.bursts++;
    };
  });
  const voices = () => page.evaluate(() => {
    const { catanTestVoices } = window as Window & {
      catanTestVoices: { tones: number; bursts: number; loops: number };
    };
    return catanTestVoices;
  });
  await page.goto('/');
  expect(await voices()).toEqual({ tones: 0, bursts: 0, loops: 0 });
  await page.getByRole('button', { name: '3 players' }).click();
  await page.getByLabel('Turn limit (seconds)').fill('45');
  await page.getByText('Board & bot options').click();
  await page.getByLabel('World seed (optional)').fill('timed-1');
  await page.getByRole('button', { name: 'Start local game' }).click();

  const clock = page.getByRole('timer');
  await expect(clock).toHaveCount(0);
  for (let round = 0; round < 2; round++) {
    await page.getByRole('button', { name: /Place settlement at/ }).first().dispatchEvent('click');
    await page.getByRole('button', { name: /Build road at/ }).first().dispatchEvent('click');
    if (round === 0) await page.clock.runFor(3500);
  }

  await expect(clock).toHaveText('0:45');
  await expect.poll(async () => (await voices()).tones).toBeGreaterThan(0);
  await page.clock.fastForward(45_000);
  await page.clock.runFor(20);
  const beforeBotRoll = await voices();
  await page.clock.runFor(980);
  await expect(page.getByText('You can offer a trade to Ada.')).toBeVisible();
  await expect.poll(async () => (await voices()).bursts).toBeGreaterThan(beforeBotRoll.bursts);
  await page.clock.runFor(5000);
  await expect(page.getByText('You can offer a trade to Ada.')).toBeVisible();

  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  const popup = page.getByRole('complementary', { name: 'Active trade' });
  async function offerTrade(wanted: 'Ore' | 'Brick') {
    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    await dialog.getByRole('button', { name: `${wanted}: 0` }).first().click();
    await dialog.getByRole('button', { name: 'Lumber: 0' }).last().click();
    await dialog.getByRole('button', { name: 'Offer trade' }).click();
    await expect(dialog).toBeHidden();
    await expect(popup.getByText('Ada', { exact: true })).toBeVisible();
    await expect(popup.getByText('Waiting')).toBeVisible();
    await expect(popup.getByText('Boris')).toHaveCount(0);
  }

  await offerTrade('Ore');
  await page.clock.runFor(750);
  await expect(popup).toBeHidden();
  await expect(page.getByText('Ada declined the trade')).toBeVisible();

  await offerTrade('Brick');
  const beforeAcceptance = await voices();
  await page.clock.runFor(750);
  await expect(popup).toBeHidden();
  await expect(page.getByText('Ada accepted the trade')).toBeVisible();
  await expect.poll(async () => (await voices()).tones).toBeGreaterThan(beforeAcceptance.tones);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: 'Harbor ambience' }).check();
  await expect.poll(async () => (await voices()).loops).toBe(1);
  await page.getByRole('checkbox', { name: 'Game audio' }).uncheck();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  const muted = await voices();
  await page.clock.runFor(12_000);
  await expect(page.getByText(/Boris is taking their turn|You can offer a trade to Boris/)).toBeVisible();
  expect(await voices()).toEqual(muted);
  expect(errors).toEqual([]);
});
