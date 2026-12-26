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

for (const [label, width, height] of [['desktop', 1440, 1000], ['phone', 390, 844]] as const) {
  test(`a declined offer can be hidden and brought back on ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = fixtureGame();
    state.config.closeDeclinedTrades = true;
    state.turn.playerId = 'ada';
    state.phase = { kind: 'turn', ...state.turn };
    give(state, 'human', { ore: 1, wheat: 1 });
    give(state, 'ada', { wood: 1, sheep: 1 });
    const game = await serveGame(page, state);
    const tray = page.getByRole('complementary', { name: 'Active trade' });
    const offers = tray.getByRole('button', { name: /^Ada’s offer/ });
    const cards = (part: Partial<ResourceMap>) => ({ wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...part });

    act(game, 'ada', { type: 'offerTrade', offer: cards({ wood: 1 }), request: cards({ ore: 1 }) });
    await expect(tray.getByRole('button', { name: 'Accept' })).toBeVisible();
    // An offer that still waits for an answer cannot be put away.
    await expect(tray.getByRole('button', { name: /^Hide/ })).toHaveCount(0);
    await tray.getByRole('button', { name: 'Decline' }).click();
    await expect(tray.getByRole('button', { name: 'Hide', exact: true })).toBeVisible();
    await page.screenshot({ path: `/tmp/catan-declined-${label}.png`, animations: 'disabled' });
    await tray.getByRole('button', { name: 'Hide', exact: true }).click();
    const restore = tray.getByRole('button', { name: 'Show 1 hidden offer' });
    await expect(restore).toBeFocused();
    await expect(offers).toHaveCount(0);
    expect((await tray.boundingBox())!.height).toBeLessThan(50);
    await page.screenshot({ path: `/tmp/catan-hidden-${label}.png`, animations: 'disabled' });
    // Hiding is only a matter of this screen.
    expect(game.state().trades[0]!.responses).toEqual({ human: 'declined' });

    // A new offer still shows up, and the hidden one stays away, also after a reconnect.
    act(game, 'ada', { type: 'offerTrade', offer: cards({ sheep: 1 }), request: cards({ wheat: 1 }) });
    await expect(offers).toHaveCount(1);
    await tray.getByRole('button', { name: 'Decline' }).click();
    await tray.getByRole('button', { name: 'Hide Ada’s offer' }).click();
    await expect(tray.getByRole('button', { name: 'Show 2 hidden offers' })).toBeVisible();
    game.disconnect();
    const offline = page.getByRole('status').filter({ hasText: /connect/i });
    await expect(offline).toBeVisible();
    await expect(offline).toBeHidden();
    await expect(offers).toHaveCount(0);

    // Bringing them back still allows a change of mind.
    await tray.getByRole('button', { name: 'Show 2 hidden offers' }).click();
    await expect(offers).toHaveCount(2);
    await tray.getByRole('button', { name: 'Accept' }).click();
    expect(game.state().trades[0]!.responses).toEqual({ human: 'accepted' });

    // The offer ends for everyone once the last settler declines it.
    act(game, 'boris', { type: 'respondTrade', offerId: game.state().trades[1]!.id, accept: false });
    await expect(offers).toHaveCount(1);
  });
}

test('a hidden offer of your own returns when somebody accepts it', async ({ page }) => {
  const state = fixtureGame();
  give(state, 'human', { wood: 1 });
  give(state, 'ada', { ore: 1 });
  const game = await serveGame(page, state);
  const tray = page.getByRole('complementary', { name: 'Active trade' });
  await offerTrade(page, 'Lumber', 'Ore');
  await tray.getByRole('button', { name: 'Hide your offer' }).click();
  await expect(tray.getByRole('button', { name: 'Cancel offer' })).toHaveCount(0);
  act(game, 'boris', { type: 'respondTrade', offerId: game.state().trades[0]!.id, accept: false });
  await expect(tray.getByRole('button', { name: 'Show 1 hidden offer' })).toBeVisible();
  act(game, 'ada', { type: 'respondTrade', offerId: game.state().trades[0]!.id, accept: true });
  await tray.getByRole('button', { name: 'Trade with Ada' }).click();
  await expect(tray).toBeHidden();
  expect(game.state().players[0]!.resources.ore).toBe(1);
});

for (const [label, width, height] of [['desktop', 1440, 1000], ['phone', 390, 844]] as const) {
  test(`an offer for any card shows what each settler would give on ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = fixtureGame();
    give(state, 'human', { wood: 1 });
    give(state, 'ada', { ore: 1 });
    give(state, 'boris', { wheat: 1 });
    const game = await serveGame(page, state);
    await page.getByRole('button', { name: 'Trade', exact: true }).click();
    const harbor = page.getByRole('dialog', { name: 'Trade harbor' });
    await harbor.getByRole('button', { name: 'Give Lumber' }).click();
    // The only card is spoken for, so there is nothing left to give as "?".
    await expect(harbor.getByRole('button', { name: 'Give any card' })).toBeDisabled();
    await harbor.getByRole('button', { name: 'Get any card' }).click();
    await expect(harbor.getByText('Each settler names the card they would give.')).toBeVisible();
    await harbor.screenshot({ path: `/tmp/catan-any-harbor-${label}.png`, animations: 'disabled' });
    await harbor.getByRole('button', { name: 'Offer trade' }).click();
    await expect(harbor).toBeHidden();

    const none = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const offerId = game.state().trades[0]!.id;
    act(game, 'ada', { type: 'respondTrade', offerId, accept: true, choice: { ...none, ore: 1 } });
    act(game, 'boris', { type: 'respondTrade', offerId, accept: true, choice: { ...none, wheat: 1 } });
    const tray = page.getByRole('complementary', { name: 'Active trade' });
    const answers = tray.getByRole('list', { name: 'Trade responses' }).getByRole('listitem');
    await expect(answers.filter({ hasText: 'Ada' }).getByRole('img', { name: 'Ore' })).toBeVisible();
    await expect(answers.filter({ hasText: 'Boris' }).getByRole('img', { name: 'Grain' })).toBeVisible();
    await page.screenshot({ path: `/tmp/catan-any-answers-${label}.png`, animations: 'disabled' });
    await tray.getByRole('button', { name: 'Trade with Boris' }).click();
    await expect(tray).toBeHidden();
    expect(game.state().players[0]!.resources).toMatchObject({ wood: 0, wheat: 1, ore: 0 });
  });

  test(`answering an offer of any card names the wanted card on ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = fixtureGame();
    state.turn.playerId = 'ada';
    state.phase = { kind: 'turn', ...state.turn };
    give(state, 'human', { ore: 1 });
    give(state, 'ada', { wood: 1, sheep: 1 });
    const game = await serveGame(page, state);
    const none = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    act(game, 'ada', { type: 'offerTrade', offer: none, request: { ...none, ore: 1 }, any: { side: 'offer', count: 1 } });
    const tray = page.getByRole('complementary', { name: 'Active trade' });
    const accept = tray.getByRole('button', { name: 'Accept' });
    await expect(accept).toBeDisabled();
    // A deal cannot swap ore for ore. Whether Ada holds the others is not given away.
    await expect(tray.getByRole('button', { name: 'Ore', exact: true })).toBeDisabled();
    for (const name of ['Lumber', 'Brick', 'Wool', 'Grain']) await expect(tray.getByRole('button', { name, exact: true })).toBeEnabled();
    await tray.getByRole('button', { name: 'Brick', exact: true }).click();
    await page.screenshot({ path: `/tmp/catan-any-choose-${label}.png`, animations: 'disabled' });
    await accept.click();
    await expect(tray.getByText('Waiting for Ada to confirm.')).toBeVisible();
    // Changing one's mind before Ada confirms.
    await tray.getByRole('button', { name: 'Wool', exact: true }).click();
    await tray.getByRole('button', { name: 'Change' }).click();
    await expect(tray.getByText('Waiting for Ada to confirm.')).toBeVisible();
    act(game, 'ada', { type: 'confirmTrade', offerId: game.state().trades[0]!.id, partnerId: 'human', choice: { ...none, sheep: 1 } });
    await expect(tray).toBeHidden();
    expect(game.state().players[0]!.resources).toMatchObject({ sheep: 1, ore: 0 });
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
