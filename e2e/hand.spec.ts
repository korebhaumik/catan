import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

for (const [width, height, scale] of [[1440, 900, 'compact'], [390, 844, 'compact'], [320, 640, 'extra-large'], [844, 390, 'compact']] as const) {
  test(`the hand dims what is not held and never clips or covers a card at ${width}px`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('catan.ui', JSON.stringify({ scale: value })), scale);
    await page.setViewportSize({ width, height });
    const state = fixtureGame();
    state.players[0]!.resources = { wood: 1, brick: 2, sheep: 12, wheat: 0, ore: 3 };
    state.bank = { ...state.bank, wood: 18, brick: 17, sheep: 7, ore: 16 };
    state.devDeck.splice(state.devDeck.indexOf('monopoly'), 1);
    state.devDeck.splice(state.devDeck.indexOf('knight'), 1);
    state.players[0]!.devCards = [
      { id: 'one', type: 'monopoly', boughtOnTurn: 0 }, { id: 'two', type: 'knight', boughtOnTurn: 0 },
    ];
    await serveGame(page, state);

    const hand = page.getByRole('region', { name: 'Your hand' });
    await expect(hand.getByRole('img', { name: 'Wool: 12', exact: true })).toBeVisible();
    await expect(hand.locator('.fan .card-holder.empty')).toHaveCount(1);
    // The count sits below the picture, never over it.
    const covered = await hand.locator('.fan .resource-card').evaluateAll((cards) => cards.filter((card) =>
      card.querySelector('.card-count')!.getBoundingClientRect().top < card.querySelector('.card-sky')!.getBoundingClientRect().bottom).length);
    expect(covered).toBe(0);
    const clipped = await hand.locator('.card-label, .card-count, .dev-label').evaluateAll((labels) =>
      labels.filter((label) => label.scrollWidth > label.clientWidth + 1).map((label) => label.textContent));
    expect(clipped).toEqual([]);

    await hand.getByRole('button', { name: 'Dev cards: 2', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Development cards' }).getByRole('article')).toHaveCount(2);
  });
}
