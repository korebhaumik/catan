import { expect, test, type Page } from '@playwright/test';
import { applyCommand, RESOURCES, type GameCommand, type GameState, type ResourceMap } from '../packages/game-engine/src/index';
import { fixtureGame, serveGame } from './gameFixture';

function give(state: GameState, playerId: string, hand: Partial<ResourceMap>) {
  const player = state.players.find(({ id }) => id === playerId)!;
  for (const resource of RESOURCES) {
    player.resources[resource] += hand[resource] ?? 0;
    state.bank[resource] -= hand[resource] ?? 0;
  }
}

type Game = Awaited<ReturnType<typeof serveGame>>;
/** Move another settler, as the server would. */
function act(game: Game, playerId: string, command: GameCommand) {
  const result = applyCommand(game.state(), playerId, command);
  if (!result.ok) throw new Error(result.error.message);
  game.update(result.state);
}

async function offerTrade(page: Page, gives: string, wants: string) {
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const harbor = page.getByRole('dialog', { name: 'Trade harbor' });
  await harbor.getByRole('button', { name: `Get ${wants}` }).click();
  await harbor.getByRole('button', { name: `Give ${gives}` }).click();
  await harbor.getByRole('button', { name: 'Offer trade' }).click();
  await expect(harbor).toBeHidden();
}

for (const [label, width, height] of [['desktop', 1440, 1000], ['phone', 390, 844]] as const) {
  test(`several offers stay open together and settle one by one on ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = fixtureGame();
    give(state, 'human', { wood: 1, sheep: 1 });
    give(state, 'ada', { ore: 1 });
    give(state, 'boris', { brick: 1 });
    const game = await serveGame(page, state);
    const tray = page.getByRole('complementary', { name: 'Active trade' });
    const heads = tray.getByRole('button', { name: /Your offer/ });

    await offerTrade(page, 'Lumber', 'Ore');
    await expect(heads).toHaveAttribute('aria-expanded', 'true');
    await offerTrade(page, 'Lumber', 'Brick');
    await offerTrade(page, 'Wool', 'Ore');
    await expect(heads).toHaveCount(3);
    // Waiting offers fold to one row each, so the island stays in view.
    await expect(tray.getByRole('button', { name: 'Cancel offer' })).toHaveCount(0);
    expect((await tray.boundingBox())!.height).toBeLessThan(height * .25);
    await page.screenshot({ path: `/tmp/catan-open-trades-${label}.png`, animations: 'disabled' });

    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    const harbor = page.getByRole('dialog', { name: 'Trade harbor' });
    await expect(harbor.getByText('You have 3 open offers. Cancel one to make another.')).toBeVisible();
    await harbor.getByRole('button', { name: 'Close dialog' }).click();

    // An offer opens by itself when somebody accepts it.
    const [first, second] = game.state().trades.map(({ id }) => id);
    act(game, 'boris', { type: 'respondTrade', offerId: second!, accept: true });
    await expect(heads.nth(1)).toHaveAttribute('aria-expanded', 'true');
    // A second acceptance must not swap the offer under the player's finger.
    act(game, 'ada', { type: 'respondTrade', offerId: first!, accept: true });
    await expect(heads.first()).toContainText('1 accepted');
    await expect(heads.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await page.screenshot({ path: `/tmp/catan-open-trades-${label}-accepted.png`, animations: 'disabled' });
    await tray.getByRole('button', { name: 'Trade with Boris' }).click();
    await expect(heads).toHaveCount(2);
    expect(game.state().players[0]!.resources).toMatchObject({ wood: 0, brick: 1, sheep: 1 });

    // The lumber backed both offers. Only its owner learns that the other one cannot be paid.
    await expect(heads.first()).toContainText('Can’t pay');
    await heads.first().click();
    await expect(tray.getByText('You no longer hold these cards.')).toBeVisible();
    await expect(tray.getByRole('button', { name: 'Trade with Ada' })).toHaveCount(0);

    // Offers survive a dropped connection.
    game.disconnect();
    const offline = page.getByRole('status').filter({ hasText: /connect/i });
    await expect(offline).toBeVisible();
    await expect(offline).toBeHidden();
    await expect(heads).toHaveCount(2);

    await tray.getByRole('button', { name: 'Cancel offer' }).click();
    await expect(heads).toHaveCount(1);
    await page.getByRole('button', { name: 'End turn' }).click();
    await expect(tray).toBeHidden();
  });
}

test('an offer that ends leaves the draft of the next one alone', async ({ page }) => {
  const state = fixtureGame();
  state.config.closeDeclinedTrades = true;
  give(state, 'human', { wood: 1 });
  const game = await serveGame(page, state);
  await offerTrade(page, 'Lumber', 'Ore');
  await offerTrade(page, 'Lumber', 'Wool');
  await page.getByRole('button', { name: 'Trade', exact: true }).click();
  const harbor = page.getByRole('dialog', { name: 'Trade harbor' });
  await harbor.getByRole('button', { name: 'Get Brick' }).click();
  // The newest offer ends first, then the older one.
  for (const { id } of [...game.state().trades].reverse()) {
    for (const player of ['ada', 'boris']) act(game, player, { type: 'respondTrade', offerId: id, accept: false });
  }
  await expect(harbor.getByText(/offers? open\./)).toHaveCount(0);
  await expect(harbor.locator('[data-resource="brick"] .net')).toHaveText('+1');
  await harbor.getByRole('button', { name: 'Give Lumber' }).click();
  await harbor.getByRole('button', { name: 'Offer trade' }).click();
  await expect(harbor).toBeHidden();
});
