import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

for (const ratio of [4, 3, 2]) {
  test(`bank trade keeps ask/give order and exchanges at ${ratio}:1`, async ({ page }) => {
    const state = fixtureGame();
    state.players[0]!.resources.wood = ratio;
    state.bank.wood -= ratio;
    if (ratio !== 4) {
      const port = Object.values(state.board.ports).find((port) => ratio === 3
        ? port.ratio === 3 : port.resource === 'wood');
      if (!port) throw new Error('Missing fixture port');
      state.board.buildings[port.vertices[0]] = { playerId: 'human', kind: 'settlement' };
    }
    const game = await serveGame(page, state);
    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
    await expect(dialog.locator('h3')).toHaveText(['You ask for', 'You give']);
    // Preserve the domestic offer while visiting the bank.
    await dialog.locator('.terms').nth(0).getByRole('button', { name: 'Grain: 0', exact: true }).click();
    await dialog.locator('.terms').nth(1).getByRole('button', { name: 'Lumber: 0', exact: true }).click();
    await dialog.getByRole('button', { name: 'Bank & ports' }).click();
    await expect(dialog.locator('h3')).toHaveText(['You ask for', `You give · ${ratio}:1 rate`]);
    const ask = dialog.locator('.terms').nth(0);
    const give = dialog.locator('.terms').nth(1);
    await expect(ask.getByRole('button', { name: 'Grain: 19', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(give.getByRole('button', { name: `Lumber: ${ratio}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await ask.getByRole('button').first().focus();
    for (let index = 0; index < 5; index++) await page.keyboard.press('Tab');
    await expect(give.getByRole('button').first()).toBeFocused();
    const submit = dialog.getByRole('button', { name: `Trade ${ratio} Lumber for 1 Grain` });
    await expect(submit).toBeEnabled();
    await ask.getByRole('button', { name: /Lumber/ }).click();
    await expect(dialog.getByRole('button', { name: `Trade ${ratio} Lumber for 1 Lumber` })).toBeDisabled();
    await ask.getByRole('button', { name: /Grain/ }).click();
    await give.getByRole('button', { name: /Ore/ }).click();
    await expect(dialog.getByRole('button', { name: `Trade ${ratio === 3 ? 3 : 4} Ore for 1 Grain` })).toBeDisabled();
    await give.getByRole('button', { name: /Lumber/ }).click();
    await dialog.getByRole('button', { name: 'Settlers', exact: true }).click();
    await expect(dialog.locator('.terms').nth(0).getByRole('button', { name: 'Grain: 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: 'Offer trade' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Bank & ports' }).click();
    await submit.click();
    await expect.poll(() => game.state().players[0]!.resources.wood).toBe(0);
    expect(game.state().players[0]!.resources.wheat).toBe(1);
    expect(game.state().bank.wheat).toBe(18);
  });
}

test('bank stock and unavailable phases disable exchanges, including before rolling', async ({ page }) => {
  const state = fixtureGame();
  state.config.allowTradeBeforeRoll = true;
  state.turn.hasRolled = false;
  state.phase = { kind: 'turn', ...state.turn };
  state.players[0]!.resources.wood = 4;
  state.bank.wood -= 4;
  state.players[1]!.resources.wheat = state.bank.wheat;
  state.bank.wheat = 0;
  const game = await serveGame(page, state);
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  await dialog.getByRole('button', { name: 'Bank & ports' }).click();
  await expect(dialog.getByRole('button', { name: 'Trade 4 Lumber for 1 Grain' })).toBeDisabled();
  await dialog.locator('.terms').first().getByRole('button', { name: /Ore/ }).click();
  await expect(dialog.getByRole('button', { name: 'Trade 4 Lumber for 1 Ore' })).toBeEnabled();
  const next = structuredClone(game.state());
  next.turn.playerId = 'ada';
  next.phase = { kind: 'turn', ...next.turn };
  game.update(next);
  await expect(dialog.getByRole('button', { name: 'Trade 4 Lumber for 1 Ore' })).toBeDisabled();
});

for (const width of [1440, 390, 320]) {
  test(`trade rows align at ${width}px with extra large text and patterns`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await serveGame(page, fixtureGame());
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Interface scale').selectOption('extra-large');
    await page.getByLabel('Colorblind-safe colors & marks').check();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
    for (const tab of ['Settlers', 'Bank & ports']) {
      await dialog.getByRole('button', { name: tab, exact: true }).click();
      await expect(dialog.locator('h3').first()).toHaveText('You ask for');
      const rows = await dialog.locator('.terms').evaluateAll((terms) => terms.map((row) => {
        const cards = [...row.querySelectorAll('.resource-card')].map((card) => card.getBoundingClientRect());
        return cards.map(({ x, y }) => ({ x, y }));
      }));
      expect(rows[0]!.map(({ x }) => x)).toEqual(rows[1]!.map(({ x }) => x));
      expect(new Set(rows[0]!.map(({ y }) => y)).size).toBe(1);
      expect(new Set(rows[1]!.map(({ y }) => y)).size).toBe(1);
    }
    await dialog.screenshot({ path: `/tmp/catan-trade-${width}.png` });
  });
}
