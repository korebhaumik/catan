import { expect, test, type Page } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

function game() {
  const state = fixtureGame();
  const vertex = Object.values(state.board.vertices).find((item) => item.hexes.length === 3)!;
  const road = Object.values(state.board.edges).find((edge) => edge.v1 === vertex.id || edge.v2 === vertex.id)!;
  state.board.buildings[vertex.id] = { playerId: 'human', kind: 'settlement' };
  state.board.roads[road.id] = 'human';
  return state;
}

// Every CSS filter between an element and the page, so a tint on any parent is caught.
const tints = (page: Page, selector: string) => page.locator(selector).first().evaluate((element) => {
  const found: string[] = [];
  for (let node: Element | null = element; node; node = node.parentElement) {
    const { filter } = getComputedStyle(node);
    if (filter !== 'none') found.push(filter);
  }
  return found;
});

for (const evening of [false, true]) {
  test(`evening ${evening ? 'on' : 'off'} ${evening ? 'lights' : 'does not light'} the map and never tints pieces or numbers`, async ({ page }) => {
    await page.addInitScript((on) => localStorage.setItem('catan.ui', JSON.stringify({ evening: on })), evening);
    await serveGame(page, game());
    await expect(page.getByRole('button', { name: 'End turn' })).toBeVisible();
    await expect(page.locator('.glitter')).toHaveCount(evening ? 1 : 0);
    await expect(page.locator('.long-shadows path')).toHaveCount(evening ? 1 : 0);
    expect((await tints(page, '.board-svg .terrain')).length).toBe(evening ? 1 : 0);
    for (const selector of ['.board-svg .window', '.board-svg .number-token', '.board-svg .sign']) {
      expect(await tints(page, selector)).toEqual([]);
    }
  });
}

test('the evening setting changes the theme straight away', async ({ page }) => {
  await serveGame(page, game());
  await expect(page.locator('.glitter')).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: /Evening at sea/ }).check();
  await expect(page.locator('.board-frame')).toHaveClass(/evening/);
  await expect(page.locator('.glitter')).toHaveCount(1);
});
