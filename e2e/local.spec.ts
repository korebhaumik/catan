import { expect, test, type Page } from '@playwright/test';

test('a six-player local voyage shows all settlers on the expanded board', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '6 players' }).click();
  await page.getByRole('button', { name: 'Board & bot options' }).click();
  const options = page.getByRole('dialog', { name: 'Board & bot options' });
  await options.getByLabel('Bot 5 name').fill('Sage');
  await options.getByRole('button', { name: 'Save options' }).click();
  await page.getByRole('button', { name: 'Start local game' }).click();
  await expect(page.locator('.hex-tile')).toHaveCount(30);
  const settlers = page.getByRole('complementary', { name: 'Settlers' });
  await expect(settlers.getByRole('button', { name: /Highlight .+ on the map/ })).toHaveCount(6);
  await expect(settlers.getByRole('button', { name: 'Highlight Sage on the map' })).toBeVisible();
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

test('local pause freezes bots and the turn clock until resumed', async ({ page }) => {
  const time = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => localStorage.setItem('catan.ui', JSON.stringify({ scale: 'extra-large', patterns: true })));
  await page.goto('/play?name=Player&players=3&turnSeconds=60&rollSeconds=20&seed=pause');

  const pause = page.getByRole('button', { name: 'Pause game' });
  const paused = page.getByRole('dialog', { name: 'Game paused' });
  const resume = paused.getByRole('button', { name: 'Resume game' });
  const settlement = page.getByRole('button', { name: /Place settlement at/ }).first();
  const road = page.getByRole('button', { name: /Build road at/ }).first();
  await settlement.dispatchEvent('click');
  await road.dispatchEvent('click');
  await pause.click();
  await expect(paused).toBeVisible();
  await expect(paused.getByText('Setup / Round 1')).toBeVisible();
  await expect(resume).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(paused).toBeVisible();
  await page.clock.runFor(5000);
  await expect(page.locator('.turn-strip')).toContainText('Ada is placing a starting settlement');

  await resume.click();
  await expect(paused).toBeHidden();
  await expect(pause).toBeFocused();
  await page.clock.runFor(3500);
  await settlement.dispatchEvent('click');
  await road.dispatchEvent('click');
  const roll = page.getByRole('button', { name: 'Roll dice' });
  await expect(roll).toBeVisible();
  await page.clock.runFor(5000);
  await pause.click();
  const clock = paused.getByRole('timer');
  await expect(clock).toHaveText('0:15');
  await page.clock.fastForward(60_000);
  await expect(clock).toHaveText('0:15');
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await roll.dispatchEvent('click');
  await expect(paused.getByRole('alert')).toHaveText('The game is paused.');
  await resume.click();
  await expect(page.getByRole('timer')).toHaveText('0:15');
  await page.clock.runFor(14_999);
  await expect(roll).toBeVisible();
  await page.clock.runFor(1);
  await expect(roll).toHaveCount(0);
});

test('resuming restores an open trade draft and its keyboard focus', async ({ page }) => {
  await page.goto('/play?players=3&turnSeconds=0&hideBankCounts=false');
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const trade = page.getByRole('dialog', { name: 'Trade harbor' });
  await trade.getByRole('button', { name: 'Bank & ports' }).click();
  const ore = trade.getByRole('button', { name: 'Get Ore', exact: true });
  await ore.click();
  await expect(ore).toHaveAttribute('aria-pressed', 'true');

  const pause = trade.getByRole('button', { name: 'Pause game' });
  await pause.press('Enter');
  const paused = page.getByRole('dialog', { name: 'Game paused' });
  await expect(paused).toBeVisible();
  await paused.getByRole('button', { name: 'Resume game' }).press('Enter');
  await expect(paused).toBeHidden();
  await expect(trade).toBeVisible();
  await expect(pause).toBeFocused();
  await expect(ore).toHaveAttribute('aria-pressed', 'true');
});

test('local game completes setup, rolls dice and survives the robber flow', async ({ page }) => {
  const errors = watchErrors(page);

  await page.goto('/play?name=Player');
  const board = page.locator('svg[aria-label="Catan board"]');
  await expect(board).toBeVisible();
  await expect(page.getByRole('region', { name: 'Bank inventory' })).toHaveCount(0);
  const ada = page.getByRole('button', { name: 'Highlight Ada on the map' });
  await ada.click();
  await expect(ada).toHaveAttribute('aria-pressed', 'true');
  await finishSetup(page);
  await expect(board.locator('.presence-road')).toHaveCount(2);
  await expect(board.locator('.presence-building').locator('..').locator('title')).toHaveText(['Ada · settlement', 'Ada · settlement']);
  await expect(board.locator('.dimmed-piece')).toHaveCount(12);

  await page.setViewportSize({ width: 390, height: 844 });
  const settlers = page.getByRole('button', { name: 'Settlers', exact: true });
  const drawer = page.getByRole('dialog', { name: 'Settlers' });
  await settlers.click();
  const boris = drawer.getByRole('button', { name: 'Highlight Boris on the map' });
  await boris.click();
  await expect(drawer).toBeHidden();
  await expect(board.locator('.presence-building').locator('..').locator('title')).toHaveText(['Boris · settlement', 'Boris · settlement']);
  await settlers.click();
  await boris.press('Enter');
  await expect(board.locator('.presence-road, .presence-building, .dimmed-piece')).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 1100 });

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
  await page.getByRole('button', { name: /green pieces/ }).click();
  const optionsButton = page.getByRole('button', { name: 'Board & bot options' });
  const setupButtons = [optionsButton, page.getByRole('button', { name: 'Start local game' }), page.getByRole('link', { name: 'Play online' })];
  const sizes = await Promise.all(setupButtons.map((button) => button.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return `${Math.round(width)}x${Math.round(height)}`;
  })));
  expect(new Set(sizes).size).toBe(1);
  const options = page.getByRole('dialog', { name: 'Board & bot options' });
  await optionsButton.click();
  await options.getByLabel('Victory points to win').fill('15');
  await options.press('Escape');
  await expect(options).toBeHidden();
  await expect(optionsButton).toBeFocused();

  await optionsButton.click();
  await expect(options.getByLabel('Victory points to win')).toHaveValue('10');
  await options.getByLabel('Victory points to win').fill('12');
  await options.getByLabel('Turn limit (seconds)').fill('45');
  await options.getByLabel('Dice roll limit (seconds)').fill('12');
  // This seed gives Ada a spare brick and makes the lumber exchange advance her goal.
  await options.getByLabel('World seed (optional)').fill('timed-17');
  await options.getByLabel('Hide bank card counts').uncheck();
  await options.getByRole('button', { name: 'Save options' }).click();
  await page.getByRole('button', { name: 'Start local game' }).click();
  await expect(page).toHaveURL(/color=green/);

  const clock = page.getByRole('timer');
  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  await expect(page.getByText('FIRST TO 12 VP')).toBeVisible();
  const bank = page.getByRole('region', { name: 'Bank inventory' });
  await expect(bank.locator('dt')).toHaveText(['Lumber', 'Brick', 'Wool', 'Grain', 'Ore', 'Dev cards']);
  await expect(bank.locator('dd')).toHaveText(['19', '19', '19', '19', '19', '25']);
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  await dialog.getByRole('button', { name: 'Bank & ports' }).click();
  await expect(dialog.getByText('19 in bank')).toHaveCount(5);
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await expect(clock).toHaveCount(0);
  for (let round = 0; round < 2; round++) {
    await page.getByRole('button', { name: /Place settlement at/ }).first().dispatchEvent('click');
    await page.getByRole('button', { name: /Build road at/ }).first().dispatchEvent('click');
    if (round === 0) await page.clock.runFor(3500);
  }

  await expect(clock).toHaveText('0:12');
  await expect(clock).toHaveAccessibleName('Time left to roll');
  await expect.poll(async () => (await voices()).tones).toBeGreaterThan(0);
  await page.clock.fastForward(12_000);
  await page.clock.runFor(20);
  await expect(clock).toHaveText('0:45');
  await expect(clock).toHaveAccessibleName('Time left this turn');
  await page.clock.fastForward(45_000);
  await page.clock.runFor(20);
  const beforeBotRoll = await voices();
  await page.clock.runFor(980);
  await expect(page.getByText('You can offer a trade to Ada.')).toBeVisible();
  await expect.poll(async () => (await voices()).bursts).toBeGreaterThan(beforeBotRoll.bursts);
  await page.clock.runFor(5000);
  await expect(page.getByText('You can offer a trade to Ada.')).toBeVisible();

  const popup = page.getByRole('complementary', { name: 'Active trade' });
  async function offerTrade(wanted: 'Ore' | 'Brick') {
    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    await dialog.getByRole('button', { name: `Get ${wanted}` }).click();
    await dialog.getByRole('button', { name: 'Give Lumber' }).click();
    await dialog.getByRole('button', { name: 'Offer trade' }).click();
    await expect(dialog).toBeHidden();
    await expect(popup.getByText('Ada', { exact: true })).toBeVisible();
    await expect(popup.getByText('Waiting', { exact: true })).toBeVisible();
    await expect(popup.getByText('Boris')).toHaveCount(0);
  }

  await offerTrade('Ore');
  await page.clock.runFor(750);
  await expect(popup).toBeHidden();
  await expect(page.getByText('Ada declined the trade')).toBeVisible();

  await offerTrade('Brick');
  await page.clock.runFor(750);
  await expect(page.getByText('Ada accepted the trade')).toBeVisible();
  // Accepting leaves the offer open until the proposer picks a partner.
  await expect(popup.getByText('Accepted', { exact: true })).toBeVisible();
  const beforeConfirmation = await voices();
  await popup.getByRole('button', { name: 'Trade with Ada' }).click();
  await expect(popup).toBeHidden();
  await expect(page.getByText(/traded with Ada/)).toBeVisible();
  await expect.poll(async () => (await voices()).tones).toBeGreaterThan(beforeConfirmation.tones);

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
