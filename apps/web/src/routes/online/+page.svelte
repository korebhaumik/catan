<script lang="ts">
  import { BOARD_MAPS, defaultBoardMap, DEFAULT_ROBBER_SECONDS, DEFAULT_ROLL_SECONDS, DEFAULT_TABLE_SIZE, type TableSize } from '@catan/game-engine';
  import { minimumRoomPlayers } from '@catan/protocol';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { RemoteSession } from '$lib/game/remoteSession.svelte';
  import GameTable from '$lib/components/GameTable.svelte';
  import GameOptionsModal from '$lib/components/GameOptionsModal.svelte';
  import { chosenPlayerName, MAX_PLAYER_NAME_LENGTH, NAME_CHOSEN_KEY, NAME_KEY, randomPlayerName } from '$lib/game/playerName';
  import { voyageRules } from '$lib/game/voyageOptions';

  import NameEditor from '$lib/components/NameEditor.svelte';
  import PortraitPicker from '$lib/components/PortraitPicker.svelte';
  import TableSizePicker from '$lib/components/TableSizePicker.svelte';
  import LobbyShell from '$lib/components/LobbyShell.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';
  import { tableAvatar, playerMarks, portraitColor } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';

  const settings = getSettings();

  let session = $state<RemoteSession | null>(null);
  let name = $state('');
  let roomCodeInput = $state('');
  let copied = $state(false);
  let copyError = $state<string | null>(null);
  let optionsOpen = $state(false);
  let capacity = $state<TableSize>(DEFAULT_TABLE_SIZE);
  let networkAvailable = $state(true);

  const room = $derived(session?.room ?? null);
  const roomCapacity = $derived(room?.capacity ?? DEFAULT_TABLE_SIZE);
  const minimum = $derived(minimumRoomPlayers(roomCapacity));
  const connecting = $derived(networkAvailable && (!session || session.connection === 'connecting'));
  const connectionLabel = $derived(
    !networkAvailable
      ? 'You’re offline. Online play requires an internet connection.'
      : session?.connection === 'online'
      ? null
      : connecting
        ? 'Connecting…'
        : 'Reconnecting…',
  );
  const isHost = $derived(Boolean(room && session?.humanId === room.hostId));
  const spectating = $derived(session?.spectating ?? false);
  const spectators = $derived(room?.spectators ?? []);
  const options = $derived({
    rules: voyageRules(room?.config), mapId: room?.config.mapId, seed: room?.boardSeed ?? '',
    turnSeconds: room?.turnSeconds ?? 0,
    rollSeconds: room?.rollSeconds ?? DEFAULT_ROLL_SECONDS,
    robberSeconds: room?.robberSeconds ?? DEFAULT_ROBBER_SECONDS,
  });

  // Leaving the room returns to the join form, which should show the name last used in the lobby.
  const memberName = $derived(session?.member?.name);
  $effect(() => {
    if (memberName) name = memberName;
  });

  // Otherwise the dialog would reopen by itself in the next lobby.
  $effect(() => {
    if (room?.status !== 'lobby') optionsOpen = false;
  });

  onMount(() => {
    const storedName = (() => {
      try {
        return chosenPlayerName(localStorage.getItem(NAME_KEY), localStorage.getItem(NAME_CHOSEN_KEY) !== null);
      } catch {
        return null;
      }
    })();
    name = chosenPlayerName(page.url.searchParams.get('name')) ?? storedName ?? randomPlayerName();
    roomCodeInput = page.url.searchParams.get('room')?.trim().toUpperCase().slice(0, 5) ?? '';
    const remote = new RemoteSession({ name });
    session = remote;
    function updateNetwork() {
      networkAvailable = navigator.onLine;
      remote.setNetworkAvailable(networkAvailable);
    }
    function resume() {
      if (document.visibilityState === 'visible') remote.resume();
    }
    updateNetwork();
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    return () => {
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
      remote.disconnect();
    };
  });

  function createRoom() {
    session?.createRoom(name, portraitColor(settings.portrait), capacity);
  }

  function joinRoom(spectate = false) {
    session?.joinRoom(roomCodeInput, name, portraitColor(settings.portrait), spectate);
  }

  async function copyInvite() {
    if (!room) return;
    const url = `${window.location.origin}/online?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      copyError = null;
      setTimeout(() => {
        copied = false;
      }, 1600);
    } catch {
      copyError = 'Could not copy the invite link. Copy the room code instead.';
    }
  }

  function leaveRoom() {
    session?.leaveRoom();
  }
</script>

<svelte:head><title>Catan · Online harbor</title></svelte:head>

{#if session && room && (room.status === 'playing' || room.status === 'finished') && session.view}
  <GameTable {session} roomCode={room.code} {connectionLabel}
    onLeave={room.status === 'finished' || spectating ? leaveRoom : null}
    onDownloadReplay={() => session?.downloadReplay()} />
{:else}
  <LobbyShell online>
    <div class="eyebrow harbor-label">
      <PixelSprite name="ship" scale={1.3} /> <span>Online harbor</span>
      {#if connecting}<span class="pending-connection" role="status">{connectionLabel}</span>{/if}
    </div>
    <h2 class="title-1">{room ? 'Assemble your crew' : 'Meet at the harbor'}</h2>

    {#if !connecting && connectionLabel}<p class="connection" role="status">{connectionLabel}</p>{/if}
    {#if session?.error}<p class="error" role="alert">{session.error}</p>{/if}

    {#if room}
      <div class="invite">
        <div class="ticket"><span class="pixel-label">Room code</span><div class="text-4xl room-code">{room.code}</div></div>
        <PixelButton class="btn-sm" icon="book" onclick={copyInvite}>{copied ? 'Copied!' : 'Copy invite link'}</PixelButton>
      </div>
      {#if copyError}<p class="error" role="alert">{copyError}</p>{/if}

      <div class="room-heading"><h3 class="pixel-label">Players · {room.players.length}/{roomCapacity}</h3><span>{isHost ? 'You are the host' : spectating ? 'You are watching' : 'Waiting for the host'}</span></div>
      <ul class="seats">
        {#each room.players as player (player.id)}
          {@const mine = player.id === session?.humanId}
          {@const away = !player.isBot && !player.connected}
          {@const note = [mine && 'You', player.isHost && 'Host', player.isBot && 'Bot', away && 'Offline'].filter(Boolean).join(', ')}
          {#snippet portrait()}
            <PixelSprite name={tableAvatar(player.color)} scale={1.9} />
            {#if player.isHost}<span class="badge host" title="Host"><PixelSprite name="crown" scale={1} /></span>
            {:else if player.isBot}<span class="badge bot" title="Bot"><PixelIcon name="bot" size={16} /></span>{/if}
          {/snippet}
          {#snippet marker()}<span class="marker" aria-label={player.color}>{playerMarks[player.color]}</span>{/snippet}
          <li class:mine class:away title={away ? `${player.name} is offline` : undefined} style:--seat-color={`var(--player-${player.color})`}>
            {#if mine}
              <NameEditor name={player.name} {note} disabled={!!connectionLabel} onSave={(next) => session?.rename(next)} {portrait} {marker} />
            {:else}
              <span class="seat-portrait">{@render portrait()}</span>
              <span class="identity">
                {@render marker()}
                <strong>{player.name}</strong>
                <span class="sr-only">{note}</span>
              </span>
            {/if}
            {#if isHost && player.isBot}
              <PixelButton class="btn-sm btn-ghost" aria-label={`Remove ${player.name}`} disabled={!!connectionLabel} onclick={() => session?.removeBot(player.id)}>Remove</PixelButton>
            {/if}
          </li>
        {/each}
        {#each Array.from({ length: roomCapacity - room.players.length }, (_, index) => room.players.length + index + 1) as seat (seat)}
          <li class="open-seat">Seat {seat} · Open</li>
        {/each}
      </ul>
      {#if spectators.length}
        <p class="spectators" aria-label="Spectators">
          <PixelIcon name="eye" size={14} /><span class="pixel-label">Watching · {spectators.filter((spectator) => spectator.connected).length}</span>
          <span class="spectator-names">{spectators.filter((spectator) => spectator.connected && spectator.id !== session?.humanId).map((spectator) => spectator.name).join(', ')}</span>
        </p>
      {/if}
      {#if spectating && memberName}
        <div class="spectator-name">
          <NameEditor name={memberName} note="You, Spectator" disabled={!!connectionLabel} onSave={(next) => session?.rename(next)}>
            {#snippet portrait()}<PixelIcon name="eye" />{/snippet}
          </NameEditor>
        </div>
      {/if}

      <p class="rules-summary">
        First to {options.rules.victoryPoints} VP · {options.turnSeconds ? `${options.turnSeconds}s per turn, ${options.rollSeconds}s to roll, ${options.robberSeconds}s for the robber` : 'No turn limit'} ·
        Bank counts {options.rules.hideBankCounts ? 'hidden' : 'visible'}
        {#if options.rules.friendlyRobber} · Friendly robber{/if}
        {#if !options.rules.allowDomesticTrade} · Bank and port trades only{/if}
        · {BOARD_MAPS[options.mapId ?? defaultBoardMap(roomCapacity)].name} map
      </p>
      <p class="hint" class:ready={room.canStart}>{room.canStart ? (isHost ? 'Your crew is ready to sail.' : 'The crew is ready. The host can start the game.')
        : room.players.length >= minimum ? 'Waiting for every settler to reconnect.'
        : `A voyage needs at least ${minimum} settlers. Invite a settler or add a bot.`}</p>
      <div class="room-actions">
        {#if spectating && room.players.length < roomCapacity}
          <PixelButton primary icon="settlement" disabled={!!connectionLabel} onclick={() => session?.setSpectating(false, portraitColor(settings.portrait))}>Take a seat</PixelButton>
        {:else if !spectating && !isHost}
          <PixelButton class="btn-ghost" disabled={!!connectionLabel} onclick={() => session?.setSpectating(true, portraitColor(settings.portrait))}>Just watch</PixelButton>
        {/if}
        {#if isHost}
          <PixelButton icon="settlement" disabled={!!connectionLabel || room.players.length >= roomCapacity} onclick={() => session?.addBot()}>Add bot</PixelButton>
        {/if}
        <PixelButton icon="compass" aria-haspopup="dialog" disabled={session?.connection !== 'online'}
          onclick={() => optionsOpen = true}>Board &amp; bot options</PixelButton>
        {#if isHost}
          <PixelButton primary icon="ship" disabled={!!connectionLabel || !room.canStart} onclick={() => session?.startGame()}>Start game</PixelButton>
        {/if}
        <PixelButton class="btn-ghost" disabled={!!connectionLabel} onclick={leaveRoom}>Leave room</PixelButton>
      </div>
    {:else}
      <p class="hint entry-hint">Host or join. Reconnect to your seat.</p>
      <div class="room-setup">
        <label class="field">
          <span class="pixel-label">Your name</span>
          <input bind:value={name} maxlength={MAX_PLAYER_NAME_LENGTH} placeholder="Pick a name" autocomplete="nickname" />
        </label>
        <PortraitPicker disabled={session?.connection !== 'online'} />
        <div class="host-row">
          <TableSizePicker bind:value={capacity} label="Room size" disabled={session?.connection !== 'online'} />
          <PixelButton primary icon="ship" disabled={session?.connection !== 'online'} onclick={createRoom}>Create room</PixelButton>
        </div>

        <form class="join" onsubmit={(event) => { event.preventDefault(); joinRoom(); }}>
          <span class="or" aria-hidden="true">or join a crew</span>
          <label class="field">
            <span class="pixel-label">Room code</span>
            <input class="code-input" bind:value={roomCodeInput} maxlength="5" placeholder="ABCDE" autocapitalize="characters" />
          </label>
          <PixelButton type="submit" disabled={session?.connection !== 'online' || roomCodeInput.trim().length < 5}>Join</PixelButton>
          <PixelButton class="btn-ghost" disabled={session?.connection !== 'online' || roomCodeInput.trim().length < 5} onclick={() => joinRoom(true)}>Watch</PixelButton>
        </form>
        <p class="hint join-hint">Games already under way seat you as a spectator.</p>
        <a class="btn btn-ghost local-link" href={`/?name=${encodeURIComponent(name.trim() || 'Player')}`}>Play locally</a>
      </div>
    {/if}
  </LobbyShell>
{/if}

{#if optionsOpen && room?.status === 'lobby'}
  <!-- A guest who becomes the host gets a fresh, editable form. -->
  {#key isHost}
    <GameOptionsModal {options} readOnly={!isHost} playerCount={roomCapacity} bots={room.players.filter((player) => player.isBot)} onClose={() => optionsOpen = false}
      onSave={(saved, bots) => {
        session?.updateRoomOptions({ config: { ...saved.rules, mapId: saved.mapId }, boardSeed: saved.seed, turnSeconds: saved.turnSeconds, rollSeconds: saved.rollSeconds, robberSeconds: saved.robberSeconds, bots });
        optionsOpen = false;
      }} />
  {/key}
{/if}

<style>
  .harbor-label { display: flex; align-items: center; gap: 8px; }
  .pending-connection { margin-inline-start: auto; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: .06em; }
  h2 { margin: 10px 0 12px; }
  .connection, .error { padding: 7px 10px; background: var(--surface-sunk); border-left: 3px solid currentColor; margin-bottom: 10px; }
  .connection { color: var(--px-gold); }
  .error { color: var(--danger); }
  .invite, .room-heading, .seats li, .join { display: flex; align-items: center; gap: 8px; }
  .invite {
    justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 12px;
    background: var(--surface-sunk); border: 2px dashed var(--px-wood); box-shadow: 0 0 0 2px var(--px-ink);
  }
  .ticket { display: grid; gap: 2px; }
  .room-code { color: var(--px-gold); font: 900 clamp(1.55rem, 2.5vw, 2.2rem)/1.15 var(--font-label); letter-spacing: .14em; text-shadow: 0 3px var(--px-bark); }
  .room-heading { justify-content: space-between; margin-top: 16px; flex-wrap: wrap; }
  .room-heading span, .hint { color: var(--muted); font-size: var(--small); }
  .hint { margin: 8px 0 12px; }
  .hint.ready { color: var(--success); }
  .entry-hint { margin: -4px 0 16px; }
  .rules-summary { margin-top: 12px; padding: 8px 10px; font-size: var(--small); color: var(--muted); background: var(--surface-sunk); border-left: 3px solid var(--line); }
  .room-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 8px; }
  .room-actions :global(.btn) { min-height: var(--control-h); padding-inline: 8px; }
  .room-actions :global(.btn:last-child:nth-child(odd)) { grid-column: 1 / -1; }
  /* Sprites differ in size, so fit each one into the same box. */
  .room-actions :global(.btn .pixel-sprite) { flex: none; width: 20px; height: 20px; }
  .seats { display: grid; gap: 2px; margin-top: 6px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .seats li { min-height: 46px; background: var(--panel-2); padding: 5px 8px; box-shadow: inset 3px 0 0 var(--seat-color, var(--line)); }
  .seats .mine { padding: 0; }
  .seat-portrait { position: relative; display: grid; place-items: center; width: 36px; height: 34px; background: var(--surface-sunk); }
  .badge { position: absolute; z-index: 1; }
  .badge.host { top: -6px; right: -7px; }
  .badge.bot { right: -5px; bottom: -3px; padding: 1px; color: var(--muted); background: var(--px-ink); }
  .away .seat-portrait { filter: grayscale(1); opacity: .5; }
  .away .identity { opacity: .55; }
  .identity { position: relative; display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; }
  .identity strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .open-seat { color: var(--muted); }
  .open-seat { justify-content: center; background: repeating-linear-gradient(-45deg, var(--panel), var(--panel) 6px, var(--panel-2) 6px, var(--panel-2) 12px) !important; font: 700 var(--fs-label) var(--font-label); letter-spacing: .12em; text-transform: uppercase; }
  .marker { color: var(--seat-color); }
  .room-setup { display: grid; gap: 14px; }
  .host-row { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: end; gap: 12px; }
  .host-row :global(.btn) { height: var(--control-h); min-height: 0; }
  .field { display: grid; gap: 6px; flex: 1; min-width: 0; }
  .field input { width: 100%; }
  .join { align-items: end; position: relative; padding-top: 14px; border-top: 2px solid var(--line-soft); }
  .or { position: absolute; top: -9px; left: 0; padding-right: 8px; background: var(--panel); color: var(--faint); font: 700 var(--fs-label)/1.3 var(--font-label); letter-spacing: .12em; text-transform: uppercase; }
  .join :global(.btn) { min-height: 40px; }
  .code-input { text-transform: uppercase; font-family: var(--font-label); letter-spacing: .13em; }
  .local-link { min-height: 38px; }
  .join-hint { margin: -8px 0 0; }
  .spectators { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 8px; color: var(--muted); font-size: var(--small); }
  .spectator-name { display: flex; margin-top: 8px; background: var(--panel-2); border: 2px solid var(--px-ink); }
  .spectator-names { min-width: 0; overflow-wrap: anywhere; }
  @media (max-width: 420px) {
    .host-row { grid-template-columns: minmax(0, 1fr); }
  }
</style>
