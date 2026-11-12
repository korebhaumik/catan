import { expect, test } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

for (const hidden of [true, false]) {
  test(`VP visibility flag ${hidden} drives player rails and final standings`, async ({ page }, testInfo) => {
    const state = fixtureGame();
    state.config.hiddenVictoryPoints = hidden;
    state.config.victoryPoints = 5;
    const vertices = Object.keys(state.board.vertices);
    state.board.buildings[vertices[0]!] = { playerId: 'human', kind: 'settlement' };
    state.board.buildings[vertices[2]!] = { playerId: 'ada', kind: 'city' };
    state.board.buildings[vertices[4]!] = { playerId: 'boris', kind: 'city' };
    state.board.buildings[vertices[6]!] = { playerId: 'boris', kind: 'city' };
    for (const [id, count] of [['human', 3], ['ada', 1], ['boris', 2]] as const) {
      for (let index = 0; index < count; index++) state.players.find((player) => player.id === id)!.devCards.push({
        id: `private-${id}-${index}`, type: 'victoryPoint', boughtOnTurn: 0,
      });
    }
    const game = await serveGame(page, state);
    for (const [name, publicPoints, total] of [['Player', 1, 4], ['Ada', 2, 3], ['Boris', 4, 6]] as const) {
      const player = page.getByRole('article').filter({ has: page.getByRole('button', { name: `Highlight ${name} on the map`, exact: true }) });
      const shown = name === 'Player' || !hidden ? total : publicPoints;
      await expect(player.getByRole('img', { name: `${shown} victory points`, exact: true })).toBeVisible();
    }
    const finished = structuredClone(state);
    finished.phase = { kind: 'gameOver', winnerId: 'boris' };
    finished.winnerId = 'boris';
    game.update(finished);
    const standings = page.getByRole('dialog', { name: 'Boris wins' }).locator('.final-scores li');
    await expect(standings).toHaveCount(3);
    await expect(standings.nth(0)).toContainText(hidden ? '5 VP' : '6 VP');
    await expect(standings.nth(1)).toContainText('Player');
    await expect(standings.nth(1)).toContainText('4 VP');
    await expect(standings.nth(2)).toContainText(hidden ? '2 VP' : '3 VP');
    await page.screenshot({ path: testInfo.outputPath('vp-standings.png') });
  });
}
