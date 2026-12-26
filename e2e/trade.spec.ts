import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

for (const ratio of [4, 3, 2]) {
  test(`bank trade keeps the settler draft and exchanges at ${ratio}:1`, async ({ page }) => {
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
    // Preserve the domestic offer while visiting the bank.
    await dialog.getByRole('button', { name: 'Get Grain' }).click();
    await dialog.getByRole('button', { name: 'Give Lumber' }).click();
    await dialog.getByRole('button', { name: 'Bank & ports' }).click();
    const lumber = dialog.locator('.rows [data-resource="wood"]');
    await expect(lumber.locator('.rate')).toHaveText(`${ratio}:1`);
    await expect(lumber).toContainText(`${ratio} in hand, ${19 - ratio} in bank`);
    const giveLumber = dialog.getByRole('button', { name: 'Give Lumber' });
    const getGrain = dialog.getByRole('button', { name: 'Get Grain' });
    await expect(giveLumber).toHaveAttribute('aria-pressed', 'true');
    await expect(getGrain).toHaveAttribute('aria-pressed', 'true');
    await giveLumber.focus();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Get Lumber' })).toBeFocused();
    const submit = dialog.getByRole('button', { name: `Trade ${ratio} Lumber for 1 Grain` });
    await expect(submit).toBeEnabled();
    await dialog.getByRole('button', { name: 'Get Lumber' }).click();
    await expect(dialog.getByRole('button', { name: `Trade ${ratio} Lumber for 1 Lumber` })).toBeDisabled();
    await getGrain.click();
    await dialog.getByRole('button', { name: 'Give Ore' }).click();
    await expect(dialog.getByRole('button', { name: `Trade ${ratio === 3 ? 3 : 4} Ore for 1 Grain` })).toBeDisabled();
    await expect(dialog.getByText(`You need ${ratio === 3 ? 3 : 4} Ore and hold 0.`)).toBeVisible();
    await giveLumber.click();
    await dialog.getByRole('button', { name: 'Settlers', exact: true }).click();
    await expect(dialog.locator('.net')).toHaveText(['−1', '0', '0', '+1', '0', '0']);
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
  await dialog.getByRole('button', { name: 'Get Ore' }).click();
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
      const rows = await dialog.locator('.rows li').evaluateAll((items) => items.map((row) =>
        [...row.querySelectorAll('button')].map((button) => button.getBoundingClientRect().x)));
      expect(rows).toHaveLength(tab === 'Settlers' ? 6 : 5);
      for (const row of rows) expect(row).toEqual(rows[0]);
      // Text must stay inside its own column, clear of the rate and the step buttons.
      const spills = await dialog.locator('.rows .about').evaluateAll((items) =>
        items.filter((item) => item.scrollWidth > item.clientWidth + 1).length);
      expect(spills).toBe(0);
      expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    await dialog.screenshot({ path: `/tmp/catan-trade-${width}.png` });
  });
}

test('settler offers step between giving and getting and show the deal before sending', async ({ page }) => {
  const state = fixtureGame();
  Object.assign(state.players[0]!.resources, { sheep: 2, wheat: 2 });
  state.bank.sheep -= 2;
  state.bank.wheat -= 2;
  const game = await serveGame(page, state);
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  const submit = dialog.getByRole('button', { name: 'Offer trade' });
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Give Lumber' })).toBeDisabled();

  await dialog.getByRole('button', { name: 'Get Ore' }).click();
  await expect(submit).toBeDisabled();
  const giveWool = dialog.getByRole('button', { name: 'Give Wool' });
  await giveWool.click();
  await giveWool.click();
  await expect(giveWool).toBeDisabled();
  await expect(dialog.locator('.net')).toHaveText(['0', '0', '−2', '0', '+1', '0']);
  await dialog.getByRole('button', { name: 'Give one less Wool' }).click();
  await expect(dialog.locator('.side .card')).toHaveText(['1', '1']);
  await submit.click();
  await expect(dialog).toBeHidden();
  expect(game.state().trades).toMatchObject([{ offer: { sheep: 1, wheat: 0 }, request: { ore: 1 } }]);
});

test('the bank opens on an exchange the hand can pay for', async ({ page }) => {
  const state = fixtureGame();
  state.players[0]!.resources.wheat = 4;
  state.bank.wheat -= 4;
  await serveGame(page, state);
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  await dialog.getByRole('button', { name: 'Bank & ports' }).click();
  await expect(dialog.getByRole('button', { name: 'Trade 4 Grain for 1 Ore' })).toBeEnabled();
});

test('the selected trade tab stays highlighted under the pointer', async ({ page }) => {
  await serveGame(page, fixtureGame());
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Trade harbor' });
  for (const name of ['Bank & ports', 'Settlers']) {
    const tab = dialog.getByRole('button', { name, exact: true });
    await tab.click();
    await tab.hover();
    await expect(tab).toHaveCSS('background-color', 'rgb(245, 206, 112)');
    await expect(tab).toHaveCSS('color', 'rgb(23, 35, 42)');
  }
});
