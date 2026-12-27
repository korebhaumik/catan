import { expect, test, type Page } from '@playwright/test';
import { createGame, type BoardMapId } from '../packages/game-engine/src/index';
import { fixtureGame, serveGame } from './gameFixture';

const board = (page: Page) => page.getByRole('group', { name: 'Catan board' });
const save = (page: Page, settings: object) =>
  page.addInitScript((value) => localStorage.setItem('catan.ui', JSON.stringify(value)), settings);

function setupGame(mapId: BoardMapId = 'classic') {
  const { players } = fixtureGame();
  return createGame({
    gameId: 'browser-fixture', seed: 'isometric', config: { mapId },
    players: players.map(({ id, name, color, isBot }) => ({ id, name, color, isBot })),
  });
}

test('the map button and the setting both switch the view, and a reload keeps it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await serveGame(page, fixtureGame());
  const button = page.getByRole('button', { name: 'Isometric view' });
  await expect(board(page)).toHaveAttribute('data-view', 'flat');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  const flat = { tiles: await board(page).locator('.hex-tile').count(), ports: await board(page).getByRole('img', { name: /port$/ }).count(),
    numbers: await board(page).locator('.number-token').count() };

  await button.click();
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(board(page).locator('.hex-tile')).toHaveCount(flat.tiles);
  await expect(board(page).getByRole('img', { name: /port$/ })).toHaveCount(flat.ports);
  await expect(board(page).locator('.number-token')).toHaveCount(flat.numbers);

  await page.reload();
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: /Isometric view/ }).uncheck();
  await expect(board(page)).toHaveAttribute('data-view', 'flat');
});

test('pieces are placed on the tilted ground with a mouse or a keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await save(page, { isometric: true });
  const game = await serveGame(page, setupGame());
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  await board(page).getByRole('button', { name: /Place settlement at/ }).nth(24).click();
  await expect(board(page).locator('.building')).toHaveCount(1);
  // Only a placed building is outlined, not the previews on the remaining spots.
  await expect(board(page).locator('.building .rim')).toHaveCount(1);
  await expect(board(page).locator('.ghost .rim')).toHaveCount(0);
  expect(Object.keys(game.state().board.buildings)).toHaveLength(1);

  const road = board(page).getByRole('button', { name: /Build road at/ }).first();
  await road.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => Object.keys(game.state().board.roads).length).toBe(1);
});

test('the entrance plays once and never holds back a later building', async ({ page }) => {
  await save(page, { isometric: true });
  await serveGame(page, setupGame());
  await expect(page.locator('.iso-scene')).toHaveClass(/arriving/);
  await expect(page.locator('.iso-scene')).not.toHaveClass(/arriving/);
  await board(page).getByRole('button', { name: /Place settlement at/ }).nth(24).click();
  const holder = board(page).locator('.late').filter({ has: page.locator('.building') });
  await expect(holder).toHaveCount(1);
  expect(await holder.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

test('a building is drawn over every road that meets it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await save(page, { isometric: true });
  const state = fixtureGame();
  // One corner has its upright road toward the viewer, the other away from the viewer.
  const inland = Object.values(state.board.vertices).filter((item) => item.edges.length === 3);
  const upright = (item: typeof inland[number]) => item.edges.map((id) => state.board.edges[id]!)
    .map((edge) => state.board.vertices[edge.v1 === item.id ? edge.v2 : edge.v1]!).find((end) => Math.abs(end.x - item.x) < .01)!;
  const near = inland.find((item) => upright(item).y > item.y)!;
  const far = inland.find((item) => upright(item).y < item.y && upright(item).id !== near.id
    && !item.edges.some((id) => near.edges.includes(id)))!;
  state.board.buildings = { [near.id]: { playerId: 'human', kind: 'settlement' }, [far.id]: { playerId: 'human', kind: 'city' } };
  state.board.roads = Object.fromEntries([...near.edges, ...far.edges].map((id) => [id, 'human']));
  await serveGame(page, state);
  await expect(board(page).locator('.building')).toHaveCount(2);
  // Document order is paint order. A road touches a building when their ground points are one road length apart at most.
  const covered = await board(page).evaluate((svg) => {
    const place = (node: Element) => {
      const { e, f } = (node as SVGGraphicsElement).transform.baseVal.consolidate()!.matrix;
      return { x: e, y: f };
    };
    const roads = Array.from(svg.querySelectorAll('.late image[href*="road-upright"]')).map((image) => image.closest('g[transform]')!);
    return Array.from(svg.querySelectorAll('.building')).map((building) => {
      const at = place(building.querySelector('g[transform]')!);
      const touching = roads.filter((road) => Math.abs(place(road).x - at.x) < 1 && Math.abs(place(road).y - at.y) < 40);
      return { touching: touching.length, over: touching.every((road) => Boolean(road.compareDocumentPosition(building) & Node.DOCUMENT_POSITION_FOLLOWING)) };
    });
  });
  expect(covered).toEqual([{ touching: 1, over: true }, { touching: 1, over: true }]);
});

test('connected roads share one glowing outline per player', async ({ page }) => {
  await save(page, { isometric: true });
  const state = fixtureGame();
  const vertex = Object.values(state.board.vertices).find((item) => item.edges.length === 3)!;
  state.board.roads[vertex.edges[0]!] = 'human';
  state.board.roads[vertex.edges[1]!] = 'human';
  state.board.roads[vertex.edges[2]!] = 'ada';
  await serveGame(page, state);
  const rims = board(page).locator('.network-rim');
  await expect(rims).toHaveCount(2);
  // Two roads and the joint between them, then the rival's single road.
  await expect(rims.first().locator('path')).toHaveCount(3);
  await expect(rims.last().locator('path')).toHaveCount(1);
  const opacity = () => rims.first().evaluate((node) => getComputedStyle(node).opacity);
  const first = await opacity();
  await expect.poll(opacity).not.toBe(first);
});

test("a player's buildings and roads glow in unison, apart from other players", async ({ page }) => {
  await save(page, { isometric: true });
  const state = fixtureGame();
  const three = Object.values(state.board.vertices).filter((item) => item.edges.length === 3);
  const [mine, other, rival] = [three[0]!, three[8]!, three[16]!];
  state.board.buildings[mine.id] = { playerId: 'human', kind: 'settlement' };
  state.board.buildings[other.id] = { playerId: 'human', kind: 'city' };
  state.board.roads[mine.edges[0]!] = 'human';
  state.board.buildings[rival.id] = { playerId: 'ada', kind: 'settlement' };
  state.board.roads[rival.edges[0]!] = 'ada';
  await serveGame(page, state);
  await expect(board(page).locator('.network-rim')).toHaveCount(2);
  for (let sample = 0; sample < 3; sample++) {
    // Read in one go: two houses and a road of one player, a house and a road of another.
    const levels = await board(page).evaluate((svg) => Array.from(svg.querySelectorAll('.building .rim, .network-rim'))
      .map((node) => getComputedStyle(node).opacity));
    expect(levels).toHaveLength(5);
    expect(new Set(levels).size).toBeLessThanOrEqual(2);
    await page.waitForTimeout(350);
  }
  const beats = await board(page).evaluate((svg) => Array.from(svg.querySelectorAll('.building .rim, .network-rim'))
    .map((node) => getComputedStyle(node).animationDelay));
  expect(new Set(beats).size).toBe(2);
});

test('the robber glows in his own color and only his tile is darkened', async ({ page }) => {
  await save(page, { isometric: true });
  const state = fixtureGame();
  const vertex = Object.values(state.board.vertices)[0]!;
  state.board.buildings[vertex.id] = { playerId: 'human', kind: 'settlement' };
  await serveGame(page, state);
  const rim = board(page).locator('.robber .rim');
  await expect(rim).toHaveCount(1);
  const fill = (node: Element) => getComputedStyle(node).fill;
  expect(await rim.evaluate(fill)).not.toBe(await board(page).locator('.building .rim').evaluate(fill));
  const opacity = () => rim.evaluate((node) => getComputedStyle(node).opacity);
  const first = await opacity();
  await expect.poll(opacity).not.toBe(first);
  const dark = await board(page).evaluate((svg) => Array.from(svg.querySelectorAll('.hex-tile'))
    .filter((tile) => getComputedStyle(tile.querySelector('.land')!).filter !== 'none')
    .map((tile) => tile.classList.contains('blocked')));
  expect(dark).toEqual([true]);
});

test('an enlarged map gets detailed pictures, and the normal ones return with the normal size', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (request) => { if (request.url().includes('-sharp')) fetched.push(request.url()); });
  await save(page, { isometric: true });
  await serveGame(page, setupGame());
  const sharp = board(page).locator('image[href*="-sharp"]');
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  await page.waitForTimeout(400);
  expect(fetched).toEqual([]);
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(sharp).not.toHaveCount(0);
  await expect(board(page).locator('.hex-tile image:not([href*="-sharp"])')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recenter board' }).click();
  await expect(sharp).toHaveCount(0);
});

test('an enlarged map keeps the normal pictures when the detailed ones cannot be fetched', async ({ page }) => {
  await page.route(/-sharp.*\.png/, (route) => route.abort());
  await save(page, { isometric: true });
  await serveGame(page, setupGame());
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  const failed = page.waitForEvent('requestfailed');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Zoom in' }).click();
  await failed;
  await expect(board(page).locator('.hex-tile image')).toHaveCount(19);
  await expect(board(page).locator('image[href*="-sharp"]')).toHaveCount(0);
});

test('a building outline glows and dims, and holds still with reduced motion', async ({ page }) => {
  await save(page, { isometric: true });
  const state = fixtureGame();
  state.board.buildings[Object.keys(state.board.vertices)[0]!] = { playerId: 'human', kind: 'settlement' };
  await serveGame(page, state);
  const rim = board(page).locator('.building .rim');
  const opacity = () => rim.evaluate((node) => getComputedStyle(node).opacity);
  const first = await opacity();
  await expect.poll(opacity).not.toBe(first);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await rim.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

for (const [mapId, width] of [['classic', 1440], ['lagoon', 390], ['peninsula', 1440]] as const) {
  test(`the ${mapId} island fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await save(page, { isometric: true });
    await serveGame(page, setupGame(mapId));
    await expect(board(page)).toHaveAttribute('data-view', 'isometric');
    await expect.poll(() => board(page).evaluate((svg) => {
      const bounds = svg.getBoundingClientRect();
      return Array.from(svg.querySelectorAll('.hex-tile, .harbor')).every((shape) => {
        const rect = shape.getBoundingClientRect();
        return rect.left >= bounds.left && rect.right <= bounds.right && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      });
    })).toBe(true);
  });
}

test('evening relights the island without tinting pieces, numbers or signs', async ({ page }) => {
  await save(page, { isometric: true, evening: true });
  const state = fixtureGame();
  const vertex = Object.values(state.board.vertices).find((item) => item.hexes.length === 3)!;
  state.board.buildings[vertex.id] = { playerId: 'human', kind: 'settlement' };
  await serveGame(page, state);
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  await expect(board(page).locator('.hex-tile image').first()).toHaveAttribute('href', /-evening/);
  for (const selector of ['.building', '.number-token', '.sign']) {
    expect(await board(page).locator(selector).first().evaluate((element) => {
      for (let node: Element | null = element; node; node = node.parentElement) if (getComputedStyle(node).filter !== 'none') return node.className.toString();
      return null;
    }), selector).toBeNull();
  }
});

test('a simple sea replaces the animated one when WebGL is missing', async ({ page }) => {
  await save(page, { isometric: true });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : Reflect.apply(original, this, [kind, ...rest]);
    } as typeof original;
  });
  await serveGame(page, fixtureGame());
  await expect(board(page)).toHaveAttribute('data-view', 'isometric');
  await expect(page.locator('.iso-scene .shallows')).toHaveCount(1);
  await expect(page.locator('.board-frame canvas')).toHaveCount(0);
});

test('the flat map stays when the isometric art cannot be fetched', async ({ page }) => {
  await page.route('**/sprites/iso/*.png*', (route) => route.request().resourceType() === 'image' ? route.abort() : route.continue());
  await serveGame(page, fixtureGame());
  await page.getByRole('button', { name: 'Isometric view' }).click();
  await expect(page.getByRole('button', { name: 'Isometric view' })).toHaveAttribute('aria-busy', 'false');
  await expect(board(page)).toHaveAttribute('data-view', 'flat');
  await expect(board(page).locator('.hex-tile')).toHaveCount(19);
});
