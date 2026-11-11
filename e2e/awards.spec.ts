import { expect, test } from '@playwright/test';
import type { GameState } from '../packages/game-engine/src/index';
import { fixtureGame, serveGame } from './gameFixture';

function award(state: GameState, kind: 'longestRoad' | 'largestArmy', holder: string | null) {
  const next = structuredClone(state);
  next.awards[kind] = holder;
  next.log.push({ seq: ++next.seq, type: kind === 'longestRoad' ? 'longestRoadChanged' : 'largestArmyChanged',
    message: `${kind} changed`, data: { holder } });
  return next;
}

test('two connected viewers celebrate both awards once and retain authoritative badges', async ({ page, browser }) => {
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  try {
    for (const client of [page, other]) {
      await client.clock.install();
      await client.addInitScript(() => {
        Object.assign(window, { awardTones: 0 });
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (...args) {
          start.apply(this, args);
          (window as Window & { awardTones: number }).awardTones++;
        };
      });
    }
    let state = fixtureGame();
    state.players[2]!.isBot = false;
    const first = await serveGame(page, state);
    const second = await serveGame(other, state, 'boris');
    for (const client of [page, other]) await client.getByRole('button', { name: 'Highlight Ada on the map' }).click();
    state = award(award(state, 'longestRoad', 'ada'), 'largestArmy', 'ada');
    first.update(state);
    second.update(state);
    for (const client of [page, other]) {
      const popup = client.getByRole('status').filter({ hasText: 'earned' });
      await expect(popup).toContainText('Ada earned Longest Road');
      const ada = client.getByRole('article').filter({ hasText: 'Ada' });
      await expect(ada.getByRole('button', { name: 'Longest Road', exact: true })).toBeVisible();
      await expect(ada.getByRole('button', { name: 'Largest Army', exact: true })).toBeVisible();
      await expect.poll(() => client.evaluate(() => (window as Window & { awardTones: number }).awardTones)).toBe(10);
      await client.clock.runFor(3600);
      await expect(popup).toContainText('Ada earned Largest Army');
      await client.clock.runFor(3600);
      await expect(client.locator('.award-announcement')).toBeHidden();
    }
    first.update(structuredClone(state));
    second.update(structuredClone(state));
    await expect(page.locator('.award-announcement')).toBeHidden();
    expect(await page.evaluate(() => (window as Window & { awardTones: number }).awardTones)).toBe(10);
    // Unclaimed transitions clear only that badge and do not celebrate a winner.
    state = award(state, 'longestRoad', null);
    first.update(state);
    await expect(page.getByRole('article').filter({ hasText: 'Ada' }).getByRole('button', { name: 'Largest Army', exact: true })).toBeVisible();
    await expect(page.locator('.award-announcement')).toBeHidden();
    // Transfer/reclaim remains visible to a rival, with muted audio and reduced motion.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Game audio').uncheck();
    await page.getByLabel('Reduce motion').check();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    state = award(state, 'largestArmy', 'boris');
    first.update(state);
    await expect(page.locator('.award-announcement')).toContainText('Boris earned Largest Army');
    await expect(page.getByRole('article').filter({ hasText: 'Boris' }).getByRole('button', { name: 'Largest Army', exact: true })).toBeVisible();
    expect(await page.locator('.celebration').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
    expect(await page.evaluate(() => (window as Window & { awardTones: number }).awardTones)).toBe(10);
    await page.clock.runFor(3600);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Game audio').check();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    const tonesBeforeReconnect = await page.evaluate(() => (window as Window & { awardTones: number }).awardTones);
    // A reconnect catches up badges but suppresses missed milestone history.
    first.disconnect();
    await expect(page.getByText('Reconnecting…', { exact: true })).toBeVisible();
    state = award(state, 'longestRoad', 'boris');
    first.update(state);
    await page.clock.runFor(1000);
    await expect(page.getByRole('article').filter({ hasText: 'Boris' }).locator('.award-badge')).toHaveCount(2);
    await expect(page.locator('.award-announcement')).toBeHidden();
    expect(await page.evaluate(() => (window as Window & { awardTones: number }).awardTones)).toBe(tonesBeforeReconnect);
    // Initial history is never celebrated after refresh either.
    await page.reload();
    await expect(page.getByRole('article').filter({ hasText: 'Boris' }).locator('.award-badge')).toHaveCount(2);
    await expect(page.locator('.award-announcement')).toBeHidden();
    expect(await page.evaluate(() => (window as Window & { awardTones: number }).awardTones)).toBe(0);
  } finally {
    await otherContext.close();
  }
});

test('a live reclaim celebrates again and switching games clears queued history', async ({ page }) => {
  await page.clock.install();
  let state = fixtureGame();
  const game = await serveGame(page, state);
  await expect(page.getByRole('button', { name: 'Highlight Ada on the map' })).toBeVisible();
  state = award(state, 'longestRoad', 'ada');
  game.update(state);
  await expect(page.locator('.award-announcement')).toContainText('Ada earned Longest Road');
  await page.clock.runFor(3600);
  state = award(state, 'longestRoad', null);
  game.update(state);
  await expect(page.getByRole('article').filter({ hasText: 'Ada' }).locator('.award-badge')).toHaveCount(0);
  await expect(page.locator('.award-announcement')).toBeHidden();
  state = award(award(state, 'longestRoad', 'ada'), 'largestArmy', 'ada');
  game.update(state);
  await expect(page.locator('.award-announcement')).toContainText('Ada earned Longest Road');
  // A new game may already have award history, which must not replay either queue.
  const next = structuredClone(state);
  next.gameId = 'next-browser-fixture';
  game.update(next);
  await expect(page.locator('.award-announcement')).toBeHidden();
  await expect(page.getByRole('article').filter({ hasText: 'Ada' }).locator('.award-badge')).toHaveCount(2);
  await page.clock.runFor(7200);
  await expect(page.locator('.award-announcement')).toBeHidden();
});

test('winning award stays visible above the game-over dialog and on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const initial = fixtureGame();
  initial.awards = { longestRoad: 'ada', largestArmy: 'ada' };
  const game = await serveGame(page, initial);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Interface scale').selectOption('extra-large');
  await page.getByLabel('Colorblind-safe colors & marks').check();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Settlers', exact: true }).click();
  const settlers = page.getByRole('dialog', { name: 'Settlers' });
  const badges = settlers.getByRole('article').filter({ hasText: 'Ada' }).locator('.award-badge');
  await expect(badges).toHaveCount(2);
  await expect(badges.nth(0)).toHaveAttribute('aria-label', 'Longest Road');
  await expect(badges.nth(1)).toHaveAttribute('aria-label', 'Largest Army');
  await expect(badges.nth(0).locator('.award-name')).toBeVisible();
  await expect(badges.nth(1).locator('.award-name')).toBeVisible();
  expect(await badges.evaluateAll((nodes) => nodes[0]!.getBoundingClientRect().bottom <= nodes[1]!.getBoundingClientRect().y)).toBe(true);
  await badges.nth(0).focus();
  await expect(settlers.getByRole('tooltip', { name: 'Longest Road', exact: true })).toBeVisible();
  await badges.nth(1).focus();
  await expect(settlers.getByRole('tooltip', { name: 'Largest Army', exact: true })).toBeVisible();
  await settlers.getByRole('button', { name: 'Close dialog' }).focus();
  expect(await settlers.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await settlers.screenshot({ path: '/tmp/catan-mobile-awards.png', animations: 'disabled' });
  await settlers.getByRole('button', { name: 'Close dialog' }).click();
  const next = award(game.state(), 'largestArmy', 'human');
  next.phase = { kind: 'gameOver', winnerId: 'human' };
  next.winnerId = 'human';
  game.update(next);
  await expect(page.getByRole('dialog', { name: 'Player wins' })).toBeVisible();
  const popup = page.locator('.award-announcement');
  await expect(popup).toBeVisible();
  await expect(popup).toContainText('Player earned Largest Army');
  await expect(popup).toHaveJSProperty('popover', 'manual');
  expect(await popup.evaluate((node) => node.matches(':popover-open'))).toBe(true);
  await page.clock.runFor(400);
  await page.screenshot({ path: '/tmp/catan-winning-award.png', animations: 'disabled' });
});

test('award names remain readable at every width with extra large text and patterns', async ({ page }) => {
  const initial = fixtureGame();
  initial.awards = { longestRoad: 'ada', largestArmy: 'ada' };
  await serveGame(page, initial);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Interface scale').selectOption('extra-large');
  await page.getByLabel('Colorblind-safe colors & marks').check();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  for (const width of [1920, 1440, 1280, 1200, 1060, 390, 320]) {
    await page.setViewportSize({ width, height: 1100 });
    if (width <= 1040) await page.getByRole('button', { name: 'Settlers', exact: true }).click();
    const settlers = width <= 1040 ? page.getByRole('dialog', { name: 'Settlers', exact: true })
      : page.getByRole('complementary', { name: 'Settlers', exact: true });
    const ada = settlers.getByRole('article').filter({ hasText: 'Ada' });
    const labels = ada.locator('.award-name');
    for (const label of await labels.all()) {
      await expect(label).toBeVisible();
      expect(await label.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    expect(await ada.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await ada.screenshot({ path: `/tmp/catan-labeled-awards-${width}.png`, animations: 'disabled' });
    if (width <= 1040) await settlers.getByRole('button', { name: 'Close dialog' }).click();
  }
});
