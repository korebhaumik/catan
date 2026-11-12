import { expect, test } from '@playwright/test';
import { applyCommand, nextInt, type GameState } from '../packages/game-engine/src/index';
import { fixtureGame, serveGame } from './gameFixture';

function roll(state: GameState, playerId: string, dice: [number, number]): GameState {
  const next = structuredClone(state);
  for (let value = 1; value < 100_000; value++) {
    const rng = { value };
    if (nextInt(rng, 6) + 1 !== dice[0] || nextInt(rng, 6) + 1 !== dice[1]) continue;
    next.rng.value = value;
    const result = applyCommand(next, playerId, { type: 'rollDice' });
    if (!result.ok) throw new Error(result.error.message);
    return result.state;
  }
  throw new Error('Cannot force dice');
}

for (const reduced of [false, true]) {
  test(`a batched seven does not animate production from an earlier roll (reduced motion: ${reduced})`, async ({ page }) => {
    const time = new Date('2026-01-01T12:00:00Z');
    await page.clock.install({ time });
    await page.clock.pauseAt(new Date(time.getTime() + 1000));
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const initial = fixtureGame();
    initial.turn.hasRolled = false;
    initial.phase = { kind: 'turn', ...initial.turn };
    const hex = Object.values(initial.board.hexes).find((candidate) => candidate.terrain === 'forest')!;
    hex.token = 2;
    const vertex = Object.values(initial.board.vertices).find((candidate) => candidate.hexes.includes(hex.id))!;
    initial.board.buildings[vertex.id] = { playerId: 'human', kind: 'settlement' };
    const game = await serveGame(page, initial);
    await expect(page.getByRole('button', { name: 'Roll dice' })).toBeVisible();

    const produced = roll(initial, 'human', [1, 1]);
    expect(produced.players[0]!.resources.wood).toBe(1);
    const ended = applyCommand(produced, 'human', { type: 'endTurn' });
    if (!ended.ok) throw new Error(ended.error.message);
    const latest = roll(ended.state, 'ada', [3, 4]);
    expect(latest.phase.kind).toBe('robber');
    game.update(latest);
    await expect(page.getByRole('img', { name: 'Dice 3 and 4', exact: true })).toBeVisible();
    await page.clock.runFor(370);
    await expect(page.locator('.dice')).not.toHaveClass(/rolling/);
    await expect(page.locator('.harvest-light, .harvest-icon')).toHaveCount(0);
    await expect(page.getByRole('img', { name: 'Lumber: 1', exact: true })).toBeVisible();
    expect(game.state().phase.kind).toBe('robber');
  });
}
