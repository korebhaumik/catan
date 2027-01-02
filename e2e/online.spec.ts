import { expect, test, type Page } from '@playwright/test';
import { fixtureGame, serveGame } from './gameFixture';

test('online pause and resume require half the human seats and survive a reconnect', async ({ page: host, browser }) => {
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const thirdContext = await browser.newContext();
  try {
    const guest = await guestContext.newPage();
    const third = await thirdContext.newPage();
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: 'Create room' }).click();
    const roomCode = await host.locator('.room-code').innerText();
    for (const [page, name, color] of [[guest, 'Guest', 'teal'], [third, 'Third', 'purple']] as const) {
      await page.goto(`/online?name=${name}&room=${roomCode}`);
      await page.getByRole('button', { name: new RegExp(`${color} pieces`) }).click();
      await page.getByRole('button', { name: 'Join', exact: true }).click();
    }
    await expect(host.getByText('Players · 3/4')).toBeVisible();
    await host.getByRole('button', { name: 'Add bot' }).click();
    await host.getByRole('button', { name: 'Start game' }).click();

    const paused = (page: Page) => page.getByRole('dialog', { name: 'Game paused' });
    const voteToPause = (page: Page) => page.getByRole('button', { name: 'Vote to pause' });
    await expect(voteToPause(guest)).toHaveAccessibleDescription('0 of 2 votes to pause.');
    await expect(voteToPause(guest)).toContainText('0/2');
    await voteToPause(host).click();
    await expect(voteToPause(guest)).toContainText('1/2');
    await expect(voteToPause(guest)).toHaveAccessibleDescription('1 of 2 votes to pause.');
    await expect(paused(host)).toBeHidden();
    await host.getByRole('button', { name: 'Withdraw pause vote' }).click();
    await expect(voteToPause(guest)).toContainText('0/2');
    await voteToPause(host).click();
    await voteToPause(guest).click();
    for (const page of [host, guest, third]) await expect(paused(page)).toBeVisible();
    const settlement = host.getByRole('button', { name: /Place settlement at/ }).first();
    await expect(host.locator('main')).toHaveAttribute('inert', '');
    await settlement.dispatchEvent('click');
    await expect(paused(host).getByRole('alert')).toContainText('The game is paused.');

    await paused(guest).getByRole('button', { name: 'Vote to resume' }).click();
    await expect(paused(host).getByText('1 of 2 votes to resume')).toBeVisible();
    await expect(paused(guest).getByText('Your vote is in')).toBeVisible();
    await guestContext.setOffline(true);
    await expect(paused(guest).getByRole('button', { name: 'Withdraw resume vote' })).toBeDisabled();
    await expect(paused(guest).getByText('You’re offline.', { exact: false })).toBeVisible();
    await guestContext.setOffline(false);
    await guest.reload();
    await expect(paused(guest).getByRole('button', { name: 'Withdraw resume vote' })).toBeVisible();
    await paused(third).getByRole('button', { name: 'Vote to resume' }).click();
    for (const page of [host, guest, third]) await expect(paused(page)).toBeHidden();
    await expect(host.getByText(/The game is paused\./)).toHaveCount(0);
    await settlement.dispatchEvent('click');
    await expect(host.getByText('Place a road connected to your new settlement.')).toBeVisible();
  } finally {
    await guestContext.close();
    await thirdContext.close();
  }
});

test('a remote pause preserves a pending discard and returns keyboard focus', async ({ page }) => {
  const state = fixtureGame();
  state.phase = { kind: 'discard', pending: { human: 4 } };
  state.players[0]!.resources.wood = 8;
  state.bank.wood -= 8;
  const game = await serveGame(page, state);
  const discard = page.getByRole('dialog', { name: 'Discard resources' });
  const lumber = discard.getByRole('button', { name: 'Discard one Lumber' });
  await lumber.press('Enter');
  await expect(discard.getByText('1 / 4 selected')).toBeVisible();

  const vote = { count: 0, required: 2, voted: false };
  game.updatePause({ paused: true, remainingTurnMs: 14_000, vote });
  const pause = page.getByRole('dialog', { name: 'Game paused' });
  await expect(pause.getByRole('button', { name: 'Vote to resume' })).toBeFocused();
  await expect(pause.getByRole('timer')).toHaveText('0:14');
  game.updatePause({ paused: false, remainingTurnMs: null, vote });
  await expect(pause).toBeHidden();
  await expect(discard.getByText('1 / 4 selected')).toBeVisible();
  await expect(lumber).toBeFocused();
});

test('a five-player room lists all seats and reconnects on mobile', async ({ page: host, browser }) => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const guest = await mobile.newPage();
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: '5 players' }).click();
    await host.getByRole('button', { name: 'Create room' }).click();
    await expect(host.getByText('Players · 1/5')).toBeVisible();
    const code = await host.locator('.room-code').innerText();
    await guest.goto(`/online?name=Guest&room=${code}`);
    await guest.getByRole('button', { name: /teal pieces/ }).click();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(guest.getByText('Players · 2/5')).toBeVisible();
    await expect(guest.getByRole('listitem')).toHaveCount(5);
    await host.getByRole('button', { name: 'Board & bot options' }).click();
    const options = host.getByRole('dialog', { name: 'Board & bot options' });
    await options.getByLabel('Board map').selectOption('peninsula');
    await options.getByRole('button', { name: 'Save options' }).click();
    await expect(guest.getByText(/Peninsula map/)).toBeVisible();
    const start = host.getByRole('button', { name: 'Start game' });
    for (const count of [3, 4, 5]) {
      await expect(start).toBeDisabled();
      await host.getByRole('button', { name: 'Add bot' }).click();
      await expect(guest.getByText(`Players · ${count}/5`)).toBeVisible();
    }
    await expect(host.getByRole('button', { name: 'Add bot' })).toBeDisabled();
    const sizes = await host.locator('.room-actions .btn').evaluateAll((buttons) =>
      buttons.map((button) => button.getBoundingClientRect()).map(({ width, height }) => `${Math.round(width)}x${Math.round(height)}`));
    expect(sizes).toHaveLength(4);
    expect(new Set(sizes).size).toBe(1);
    await start.click();
    await expect(guest.locator('.hex-tile')).toHaveCount(30);
    await expect(host.locator('.hex-tile')).toHaveCount(30);
    const layout = (page: Page) => page.locator('.hex-tile').evaluateAll((tiles) =>
      tiles.map((tile) => [tile.getAttribute('transform'), tile.querySelector('title')?.textContent]));
    expect(await layout(guest)).toEqual(await layout(host));
    await expect(host.getByRole('complementary', { name: 'Settlers' }).getByRole('article')).toHaveCount(5);
    await guest.reload();
    await expect(guest.getByText(`Room ${code}`)).toBeVisible();
    await guest.getByRole('button', { name: 'Settlers', exact: true }).click();
    const rail = guest.getByRole('dialog', { name: 'Settlers' });
    await expect(rail.getByRole('article')).toHaveCount(5);
    await expect(rail.getByRole('article').filter({ hasText: 'Guest' })).toContainText('You');
  } finally {
    await mobile.close();
  }
});

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function clickBoardAction(page: Page): Promise<boolean> {
  const action = page.locator('svg [role=button]').first();
  if ((await action.count()) === 0) return false;
  await action.dispatchEvent('click');
  await page.waitForTimeout(300);
  return true;
}

async function finishOnlineSetup(host: Page, guest: Page): Promise<void> {
  for (let round = 0; round < 60; round += 1) {
    const hostText = await host.locator('body').innerText();
    if (hostText.includes('Roll dice')) return;
    if (
      hostText.includes('Place your starting settlement') ||
      hostText.includes('Place a road connected')
    ) {
      await clickBoardAction(host);
    }
    const guestText = await guest.locator('body').innerText();
    if (
      guestText.includes('Place your starting settlement') ||
      guestText.includes('Place a road connected')
    ) {
      await clickBoardAction(guest);
    }
    await host.waitForTimeout(300);
  }
  throw new Error('Online setup did not reach the host turn');
}

async function takeTurn(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Roll dice' }).click();
  await page.waitForTimeout(700);

  if ((await page.locator('body').innerText()).includes('Move the robber')) {
    await clickBoardAction(page);
    if ((await page.locator('body').innerText()).includes('Choose a player to rob')) {
      await page.locator('.fixed .btn').first().click();
      await page.waitForTimeout(400);
    }
  }

  const endTurn = page.getByRole('button', { name: 'End turn' });
  if ((await endTurn.count()) > 0) {
    await endTurn.click();
    await page.waitForTimeout(500);
  }
}

test('two players complete an online game turn and the host reconnects', async ({ browser }) => {
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const guestContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const errors = [...watchErrors(host), ...watchErrors(guest)];

  try {
    await host.goto('/online?name=Host');
    await expect(host.getByRole('button', { name: 'Create room' })).toBeEnabled();
    await host.getByRole('button', { name: 'Create room' }).click();
    await expect(host.getByText('Players · 1/4')).toBeVisible();
    const roomCode = (await host.locator('.text-4xl').first().innerText()).trim();
    expect(roomCode).toMatch(/^[A-Z2-9]{5}$/);

    await guest.goto(`/online?name=Guest&room=${roomCode}`);
    await expect(guest.getByLabel('Room code')).toHaveValue(roomCode);
    await guest.getByRole('button', { name: /purple pieces/ }).click();
    await expect(guest.getByRole('button', { name: 'Join', exact: true })).toBeEnabled();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(guest.getByText('Players · 2/4')).toBeVisible();
    await expect(host.getByText('Players · 2/4')).toBeVisible();
    await expect(host.getByRole('listitem').filter({ hasText: 'Guest' })).toHaveAttribute('style', /--player-purple/);

    await host.getByRole('button', { name: 'Add bot' }).click();
    await expect(host.getByText('Players · 3/4')).toBeVisible();
    await expect(guest.getByText('Players · 3/4')).toBeVisible();

    // Everyone can read the options, but only the host can change them.
    await guest.getByRole('button', { name: 'Board & bot options' }).click();
    const shared = guest.getByRole('dialog', { name: 'Board & bot options' });
    await expect(shared.getByText('Only the host can change these options.')).toBeVisible();
    await expect(shared.getByLabel('Victory points to win')).toHaveValue('10');
    for (const control of await shared.locator('input, select').all()) await expect(control).toBeDisabled();
    await expect(shared.getByRole('button', { name: 'Save options' })).toHaveCount(0);
    await expect(shared.getByRole('button', { name: 'Keep this island' })).toHaveCount(0);

    await host.getByRole('button', { name: 'Board & bot options' }).click();
    const options = host.getByRole('dialog', { name: 'Board & bot options' });
    await options.getByLabel('Victory points to win').fill('12');
    await options.getByLabel('Turn limit (seconds)').fill('120');
    await options.getByLabel('World seed (optional)').fill('online-island');
    await options.getByLabel('Board map').selectOption('lagoon');
    await options.getByLabel('Bot 1 name').fill('Sage');
    await options.getByLabel('Hide bank card counts').uncheck();
    await options.getByRole('button', { name: 'Save options' }).click();
    // The open read-only dialog follows what the host saves.
    await expect(shared.getByLabel('Victory points to win')).toHaveValue('12');
    await expect(shared.getByLabel('World seed (optional)')).toHaveValue('online-island');
    await expect(shared.getByLabel('Board map')).toHaveValue('lagoon');
    await expect(shared.getByLabel('Bot 1 name')).toHaveValue('Sage');
    await expect(shared.getByLabel('Hide bank card counts')).not.toBeChecked();
    await shared.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(shared).toBeHidden();
    await expect(guest.getByText('First to 12 VP · 120s per turn, 15s to roll, 20s for the robber · Bank counts visible')).toBeVisible();
    await expect(guest.getByText(/Lagoon map/)).toBeVisible();
    await expect(guest.getByRole('listitem').filter({ hasText: 'Sage' })).toBeVisible();

    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.locator('.hex-tile')).toHaveCount(24);
    await expect(guest.locator('.hex-tile')).toHaveCount(24);
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();
    await expect(guest.getByText('FIRST TO 12 VP')).toBeVisible();
    await expect(guest.getByRole('timer')).toHaveCount(0);
    await guest.setViewportSize({ width: 390, height: 844 });
    await guest.getByRole('button', { name: 'Log & build costs' }).click();
    const desk = guest.getByRole('dialog', { name: 'Captain’s desk' });
    await expect(desk.getByRole('region', { name: 'Bank inventory' }).locator('dd')).toHaveText(['19', '19', '19', '19', '19', '25']);
    await desk.getByRole('button', { name: 'Close dialog' }).click();
    await guest.setViewportSize({ width: 1440, height: 1100 });
    await guest.getByRole('button', { name: 'Trade', exact: true }).click();
    const trade = guest.getByRole('dialog', { name: 'Trade harbor' });
    await trade.getByRole('button', { name: 'Bank & ports' }).click();
    await expect(trade.getByText('19 in bank').first()).toBeVisible();
    await trade.getByRole('button', { name: 'Close dialog' }).click();

    await host.getByRole('button', { name: 'Vote to pause' }).click();
    const guestPause = guest.getByRole('dialog', { name: 'Game paused' });
    await expect(guestPause).toBeVisible();
    await guestPause.getByRole('button', { name: 'Vote to resume' }).click();
    await expect(host.getByRole('dialog', { name: 'Game paused' })).toBeHidden();

    await finishOnlineSetup(host, guest);
    await expect(host.getByRole('timer')).toBeVisible();
    await expect(guest.getByRole('timer')).toBeVisible();
    await takeTurn(host);
    await expect(guest.getByRole('button', { name: 'Roll dice' })).toBeVisible();
    await takeTurn(guest);
    await expect(host.getByRole('button', { name: 'Roll dice' })).toBeVisible({ timeout: 25_000 });

    await host.reload();
    await expect(host.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(host.getByText(`Room ${roomCode}`)).toBeVisible();

    expect(errors).toEqual([]);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test('a late visitor spectates without a hand or controls and a player keeps their seat', async ({ browser }) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const watcherContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const watcher = await watcherContext.newPage();
  const errors = [...watchErrors(host), ...watchErrors(guest), ...watchErrors(watcher)];

  try {
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: 'Create room' }).click();
    await expect(host.getByText('Players · 1/4')).toBeVisible();
    const roomCode = (await host.locator('.text-4xl').first().innerText()).trim();

    await guest.goto(`/online?name=Guest&room=${roomCode}`);
    await guest.getByRole('button', { name: /purple pieces/ }).click();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(host.getByText('Players · 2/4')).toBeVisible();
    await host.getByRole('button', { name: 'Add bot' }).click();
    await expect(host.getByText('Players · 3/4')).toBeVisible();
    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();

    // Opening the invite after the start seats the visitor as a spectator.
    await watcher.goto(`/online?name=Watcher&room=${roomCode}`);
    await watcher.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(watcher.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(watcher.getByText('Spectating')).toBeVisible();
    await expect(watcher.locator('.hex-tile')).toHaveCount(await host.locator('.hex-tile').count());
    await expect(watcher.getByRole('button', { name: 'Road' })).toHaveCount(0);
    await expect(watcher.getByRole('button', { name: /Dev cards/ })).toHaveCount(0);
    await expect(watcher.getByRole('button', { name: /Vote to pause/ })).toHaveCount(0);
    await expect(watcher.getByRole('button', { name: 'Leave room' })).toBeVisible();
    await expect(guest.getByText('Spectating')).toHaveCount(0);

    // A seated player who reloads is restored to the seat, not turned into a spectator.
    await guest.reload();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();
    await expect(guest.getByRole('button', { name: /Dev cards/ })).toBeVisible();
    await expect(guest.getByText('Spectating')).toHaveCount(0);

    await watcher.getByRole('button', { name: 'Leave room' }).click();
    await expect(watcher.getByRole('button', { name: 'Create room' })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await hostContext.close();
    await guestContext.close();
    await watcherContext.close();
  }
});

test('players join with a random name and change it in the lobby', async ({ page: host, browser }) => {
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const hostErrors = watchErrors(host);
  const guestErrors = watchErrors(guest);
  const randomName = /^[a-z]+-[a-z]+$/;

  try {
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: 'Create room' }).click();
    const roomCode = (await host.locator('.room-code').innerText()).trim();

    // "Player" is the home page's default, not a name somebody picked.
    await guest.goto(`/online?name=Player&room=${roomCode}`);
    await expect(guest.getByLabel('Your name')).toHaveValue(randomName);
    const given = await guest.getByLabel('Your name').inputValue();
    await guest.getByRole('button', { name: /purple pieces/ }).click();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(host.locator('.seats')).toContainText(given);
    await expect(guest.getByRole('button', { name: 'Edit name' })).toHaveCount(1);

    // Pictures carry the roles: a crown for the host, and no second line of text.
    await expect(guest.locator('.seats li').first().getByTitle('Host')).toBeVisible();
    await expect(guest.locator('.seats').getByTitle('Host')).toHaveCount(1);
    const row = guest.locator('.name-row');
    const resting = await row.boundingBox();
    // Anywhere on the row opens the editor, and the row keeps its size.
    await row.click({ position: { x: 90, y: 20 } });
    const input = guest.getByLabel('Your name');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(given);
    expect(await row.boundingBox()).toEqual(resting);
    await guest.getByRole('button', { name: 'Roll a random name' }).click();
    await expect(guest.locator('.rolling')).toHaveCount(0);
    await expect(input).toHaveValue(randomName);
    await input.fill('   ');
    await expect(guest.getByRole('button', { name: 'Save name' })).toBeDisabled();
    await input.press('Escape');
    await expect(guest.locator('.seats')).toContainText(given);

    await guest.getByRole('button', { name: 'Edit name' }).click();
    await input.fill('Mira');
    await input.press('Enter');
    await expect(host.locator('.seats')).toContainText('Mira');
    await expect(host.locator('.seats')).not.toContainText(given);
    await expect(guest.getByRole('button', { name: 'Edit name' })).toBeFocused();

    await guest.goto('/');
    await expect(host.getByTitle('Mira is offline')).toBeVisible();

    // The new name outlives a reload of the original link and a switch to spectating.
    await guest.goto(`/online?name=Stale&room=${roomCode}`);
    await expect(guest.locator('.seats')).toContainText('Mira');
    await guest.getByRole('button', { name: 'Just watch' }).click();
    await expect(host.locator('.spectators')).toContainText('Mira');
    await guest.getByRole('button', { name: 'Edit name' }).click();
    await input.fill('Lookout');
    await guest.getByRole('button', { name: 'Save name' }).click();
    await expect(host.locator('.spectators')).toContainText('Lookout');

    await guest.getByRole('button', { name: 'Leave room' }).click();
    await expect(guest.getByLabel('Your name')).toHaveValue('Lookout');

    // "Player" typed on purpose is a name like any other on the next visit.
    await guest.getByLabel('Your name').fill('Player');
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(host.locator('.seats')).toContainText('Player');
    await guest.getByRole('button', { name: 'Leave room' }).click();
    await guest.goto('/online');
    await expect(guest.getByLabel('Your name')).toHaveValue('Player');
    expect([...hostErrors, ...guestErrors]).toEqual([]);
  } finally {
    await guestContext.close();
  }
});

test('a rename survives a dropped connection and explains when the game started first', async ({ page: host, browser }) => {
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  let onRename: 'drop' | 'hold' = 'drop';
  let releaseRename: (() => void) | undefined;
  let sendLaterView: (() => void) | undefined;
  await guest.routeWebSocket('**/ws', (socket) => {
    const server = socket.connectToServer();
    server.onMessage((raw) => {
      socket.send(raw);
      const message = JSON.parse(String(raw));
      if (message.type !== 'view') return;
      message.view.seq += 1;
      message.view.log.push({ ...message.view.log.at(-1), seq: message.view.seq, message: 'Somebody moved.' });
      sendLaterView = () => socket.send(JSON.stringify(message));
    });
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.type !== 'joinRoom' || message.color) server.send(raw);
      else if (onRename === 'drop') { void server.close(); void socket.close(); }
      else releaseRename = () => server.send(raw);
    });
  });

  try {
    await host.goto('/online?name=Host');
    await host.getByRole('button', { name: 'Create room' }).click();
    const roomCode = (await host.locator('.room-code').innerText()).trim();
    await guest.goto(`/online?name=Guest&room=${roomCode}`);
    await guest.getByRole('button', { name: /purple pieces/ }).click();
    await guest.getByRole('button', { name: 'Join', exact: true }).click();
    await guest.getByRole('button', { name: 'Edit name' }).click();
    const input = guest.getByLabel('Your name');
    await input.fill('Mira');
    await input.press('Enter');
    await expect(guest.getByText('Reconnecting…')).toBeVisible();
    await expect(guest.getByText('Reconnecting…')).toHaveCount(0);
    await expect(input).toHaveValue('Mira');

    onRename = 'hold';
    await guest.getByRole('button', { name: 'Save name' }).click();
    await expect.poll(() => Boolean(releaseRename)).toBe(true);
    await host.getByRole('button', { name: 'Add bot' }).click();
    await host.getByRole('button', { name: 'Start game' }).click();
    await expect(guest.locator('svg[aria-label="Catan board"]')).toBeVisible();
    releaseRename!();
    const notice = guest.getByRole('alert').filter({ hasText: 'The game started before your new name was saved' });
    await expect(notice).toBeVisible();
    // Somebody else's move must not wipe the notice before it is read.
    sendLaterView!();
    await guest.waitForTimeout(300);
    await expect(notice).toBeVisible();
  } finally {
    await guestContext.close();
  }
});

test('returning to the app reconnects a socket that went silent while suspended', async ({ page }) => {
  let connections = 0;
  let silent = false;
  const pings: number[] = [];
  await page.routeWebSocket('**/ws', (route) => {
    connections += 1;
    route.onMessage((raw) => {
      const message = JSON.parse(String(raw));
      if (message.type !== 'ping') return;
      pings.push(connections);
      if (!silent) route.send(JSON.stringify({ type: 'pong', at: message.at }));
    });
    route.send(JSON.stringify({ type: 'welcome', protocolVersion: 1, token: 't', playerId: 'p', name: 'P', roomCode: null }));
  });
  await page.goto('/online');
  await expect.poll(() => connections).toBe(1);
  const resume = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await resume();
  await page.waitForTimeout(3500);
  // A socket that answers the probe stays open.
  expect(connections).toBe(1);
  silent = true;
  await resume();
  await expect.poll(() => connections, { timeout: 6000 }).toBe(2);
  expect(pings).toEqual([1, 1]);
});
