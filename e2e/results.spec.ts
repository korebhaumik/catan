import { expect, test } from '@playwright/test';
import { createGame, PORTRAIT_COLORS, type GameEvent } from '../packages/game-engine/src';
import { fixtureGame, serveGame } from './gameFixture';

test('final results show match stats and can be reopened after reviewing the read-only board', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('catan.ui', JSON.stringify({ scale: 'extra-large', patterns: true })));
  const state = fixtureGame();
  const client = await serveGame(page, state);
  await expect(page.getByRole('button', { name: 'Trade', exact: true })).toBeVisible();

  const final = structuredClone(state);
  const vertexId = Object.keys(final.board.vertices)[0]!;
  const emit = (event: Omit<GameEvent, 'seq'>) => final.log.push({ ...event, seq: ++final.seq });
  final.board.buildings[vertexId] = { playerId: 'human', kind: 'city' };
  emit({ type: 'setupSettlementPlaced', message: 'Placed a settlement', playerId: 'human', data: { vertexId } });
  emit({ type: 'turnStarted', message: 'First turn', playerId: 'human' });
  emit({ type: 'cityBuilt', message: 'Upgraded to a city', playerId: 'human', data: { vertexId } });
  emit({ type: 'turnStarted', message: 'Second turn', playerId: 'human' });
  final.players[0]!.devCards.push({ id: 'points', type: 'victoryPoint', boughtOnTurn: 0 });
  emit({ type: 'devCardBought', message: 'Bought a card', playerId: 'human', data: { type: 'victoryPoint' }, privateTo: ['human'] });
  emit({ type: 'diceRolled', message: 'Rolled a seven', playerId: 'human', data: { total: 7 } });
  final.turnNumber = 2;
  final.phase = { kind: 'gameOver', winnerId: 'human' };
  final.winnerId = 'human';
  client.update(final);

  const results = page.getByRole('dialog', { name: 'Player wins' });
  const review = page.getByRole('button', { name: 'Show Results' });
  await expect(results).toBeVisible();
  await results.getByRole('button', { name: 'Scoring' }).click();
  await expect(results.getByRole('table', { name: 'Victory point composition' })).toContainText('Player');
  await expect(results.getByText('Victory points by turn')).toBeVisible();
  await results.getByText('Scores by turn', { exact: true }).click();
  await expect(results.getByRole('region', { name: 'Victory point history' })).toBeVisible();
  await results.getByRole('button', { name: 'View Board' }).click();
  await expect(results).toBeHidden();
  await expect(review).toBeFocused();
  await expect(page.getByText('Board review', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Roll dice|Trade|End turn|Buy dev|Build road at|Place settlement at/ })).toHaveCount(0);
  const board = page.locator('svg[aria-label="Catan board"]');
  await expect(board).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('board-review.png'), animations: 'disabled' });
  const beforeZoom = await board.getAttribute('viewBox');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(board).not.toHaveAttribute('viewBox', beforeZoom!);
  const zoomed = await board.getAttribute('viewBox');
  await page.getByRole('button', { name: 'Settlers', exact: true }).click();
  const settlers = page.getByRole('dialog', { name: 'Settlers' });
  await expect(settlers.getByRole('img', { name: '3 victory points' })).toBeVisible();
  await settlers.getByRole('button', { name: 'Close dialog' }).click();

  await review.click();
  await expect(results.getByRole('button', { name: 'Scoring' })).toHaveAttribute('aria-pressed', 'true');
  await expect(results.getByRole('region', { name: 'Victory point history' })).toBeVisible();
  await results.getByRole('button', { name: 'Dice', exact: true }).click();
  await expect(results.getByText('1 roll', { exact: true })).toBeVisible();
  await expect(results.getByRole('table', { name: 'Rolls by player' })).toBeVisible();
  await results.getByRole('button', { name: 'Resources' }).click();
  await expect(results.getByRole('table', { name: 'Resources blocked by the robber' })).toBeVisible();
  const gained = results.getByRole('region', { name: 'Resources gained' });
  expect(await gained.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await results.locator('.results-content').evaluate((node) => node.scrollTop = node.scrollHeight);
  await expect(results.getByRole('button', { name: 'View Board' })).toBeInViewport();
  await expect(results.getByRole('button', { name: 'Resources' })).toBeInViewport();
  await results.locator('.results-content').evaluate((node) => node.scrollTop = 0);
  await results.screenshot({ path: testInfo.outputPath('mobile-results.png'), animations: 'disabled' });
  await results.getByRole('button', { name: 'Trades & robber' }).click();
  await expect(results.getByRole('table', { name: 'Robber targeting' })).toBeVisible();
  await results.getByRole('button', { name: 'Development & builds' }).click();
  await expect(results.getByRole('table', { name: 'Development cards' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(results).toBeHidden();
  await expect(review).toBeFocused();
  await expect(board).toHaveAttribute('viewBox', zoomed!);

  await page.setViewportSize({ width: 1280, height: 900 });
  const bar = (await page.locator('.review-bar').boundingBox())!;
  expect(Math.abs(bar.x + bar.width / 2 - 640)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('desktop-board-review.png'), animations: 'disabled' });
  await review.click();
  await results.getByRole('button', { name: 'Overview' }).click();
  await results.screenshot({ path: testInfo.outputPath('desktop-overview.png'), animations: 'disabled' });
  await results.getByRole('button', { name: 'Scoring' }).click();
  await results.screenshot({ path: testInfo.outputPath('desktop-scoring.png'), animations: 'disabled' });
});

test('all compact results tables fit and the winner header lines up on phones', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('catan.ui', JSON.stringify({ scale: 'extra-large' })));
  const state = createGame({
    gameId: 'phone-results', seed: 'phone-results', config: { hideBankCounts: false },
    players: PORTRAIT_COLORS.map((color, index) => ({
      id: index === 0 ? 'human' : color, name: `Settler with a long name ${index + 1}`, color,
    })),
  });
  state.turnNumber = 35;
  state.winnerId = 'human';
  state.phase = { kind: 'gameOver', winnerId: 'human' };
  await serveGame(page, state);
  const results = page.getByRole('dialog');
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 852 });
    const header = results.locator('.results-heading');
    const aligned = await header.evaluate((element) => {
      const boxes = ['.winner-portrait', '.board-button'].map((selector) =>
        element.querySelector(selector)!.getBoundingClientRect());
      return Math.max(...boxes.map(({ y, height }) => y + height / 2))
        - Math.min(...boxes.map(({ y, height }) => y + height / 2));
    });
    expect(aligned).toBeLessThanOrEqual(1);
    for (const tab of ['Scoring', 'Dice', 'Resources', 'Trades & robber', 'Development & builds']) {
      await results.getByRole('button', { name: tab, exact: true }).click();
      if (tab === 'Scoring') await results.getByText('Scores by turn', { exact: true }).click();
      const overflow = await results.locator('.table-scroll').evaluateAll((tables) =>
        tables.filter((table) => table.scrollWidth > table.clientWidth + 1).map((table) => table.getAttribute('aria-label')));
      expect(overflow).toEqual([]);
      const wrapped = await results.locator('thead th').evaluateAll((headers) =>
        headers.filter((header) => getComputedStyle(header).whiteSpace !== 'nowrap').map((header) => header.textContent));
      expect(wrapped).toEqual([]);
    }
    await page.screenshot({ path: testInfo.outputPath(`compact-builds-${width}.png`), animations: 'disabled' });
  }
});
