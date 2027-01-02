<script lang="ts">
  import { BOARD_MAPS, defaultBoardMap, DEFAULT_ROBBER_SECONDS, DEFAULT_ROLL_SECONDS, DEFAULT_TABLE_SIZE, supportsBoardMap, type TableSize } from '@catan/game-engine';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PortraitPicker from '$lib/components/PortraitPicker.svelte';
  import LobbyShell from '$lib/components/LobbyShell.svelte';
  import GameOptionsModal from '$lib/components/GameOptionsModal.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import TableSizePicker from '$lib/components/TableSizePicker.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { portraitColor } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';
  import { DEFAULT_BOT_NAMES } from '$lib/game/localSession.svelte';
  import { DEFAULT_LOCAL_TURN_SECONDS, voyageRules, writeVoyageOptions, type VoyageOptions } from '$lib/game/voyageOptions';

  const settings = getSettings();
  let name = $state('Player');
  let playerCount = $state<TableSize>(DEFAULT_TABLE_SIZE);
  let botNames = $state([...DEFAULT_BOT_NAMES]);
  let options = $state<VoyageOptions>({
    rules: voyageRules(), mapId: undefined, seed: '',
    turnSeconds: DEFAULT_LOCAL_TURN_SECONDS, rollSeconds: DEFAULT_ROLL_SECONDS, robberSeconds: DEFAULT_ROBBER_SECONDS,
  });
  const localOptions = $derived({
    ...options,
    mapId: options.mapId && supportsBoardMap(options.mapId, playerCount) ? options.mapId : undefined,
  });
  let optionsOpen = $state(false);
  let starting = $state(false);
  let ready = $state(false);
  onMount(() => {
    name = page.url.searchParams.get('name')?.trim().slice(0, 18) || name;
    ready = true;
  });

  async function startLocalGame() {
    if (!ready || starting) return;
    starting = true;
    const params = new URLSearchParams({ name: name.trim() || 'Player', players: String(playerCount), color: portraitColor(settings.portrait) });
    writeVoyageOptions(params, localOptions);
    botNames.slice(0, playerCount - 1).forEach((bot, i) => params.set(`bot${i + 1}`, bot.trim()));
    try { await goto(`/play?${params}`); } finally { starting = false; }
  }
</script>

<svelte:head><title>Catan · The Island Table</title></svelte:head>

<LobbyShell>
  <div class="eyebrow"><PixelSprite name="ship" scale={1.2} /> Local voyage</div>
  <h2 class="title-1">Chart a new game</h2>
  <p class="intro">{BOARD_MAPS[localOptions.mapId ?? defaultBoardMap(playerCount)].name} map · First to {options.rules.victoryPoints} victory points.</p>

  <form onsubmit={(event) => { event.preventDefault(); void startLocalGame(); }}>
    <div class="group">
      <label class="field"><span class="pixel-label">Your name</span><input name="name" bind:value={name} maxlength="18" placeholder="Player" autocomplete="nickname" /></label>
      <PortraitPicker disabled={!ready} />
    </div>
    <div class="group button-row">
      <TableSizePicker bind:value={playerCount} disabled={!ready} />
      <PixelButton icon="compass" disabled={!ready} aria-haspopup="dialog" onclick={() => optionsOpen = true}>Board &amp; bot options</PixelButton>
    </div>
    <div class="button-row">
      <PixelButton type="submit" primary icon="ship" disabled={!ready || starting}>{starting ? 'Setting sail…' : 'Start local game'}</PixelButton>
      <a class="btn btn-ghost" href={`/online?name=${encodeURIComponent(name.trim() || 'Player')}`}>Play online <span aria-hidden="true">→</span></a>
    </div>
  </form>
</LobbyShell>

{#if optionsOpen}
  <GameOptionsModal options={localOptions} {playerCount} bots={botNames.slice(0, playerCount - 1).map((name, index) => ({ id: String(index), name }))}
    onClose={() => optionsOpen = false} onSave={(saved, bots) => {
      options = saved;
      for (const bot of bots) botNames[Number(bot.playerId)] = bot.name;
      optionsOpen = false;
    }} />
{/if}

<style>
  h2 { margin-top: 8px; }
  .intro { color: var(--muted); margin: 4px 0 20px; }
  form { display: flex; flex-direction: column; gap: 20px; flex: 1; }
  .group { display: grid; gap: 18px; padding-bottom: 20px; border-bottom: 2px solid var(--line-soft); }
  /* Both rows share these columns, so all three buttons are one size. */
  .button-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: end; gap: 12px; }
  .button-row > :global(.btn) { height: var(--control-h); min-height: 0; padding-inline: 8px; }
  /* Room for a label that wraps onto two lines. */
  :global([data-scale='extra-large']) .button-row > :global(.btn) { height: 54px; }
  .button-row > :global(.btn .pixel-sprite) { flex: none; width: 20px; height: 20px; }
  .field { display: grid; gap: 6px; }
  .field input { width: 100%; min-height: 46px; }
  /* Spare panel height goes evenly around the table row, not into one gap. */
  .group.button-row { flex: 1 0 auto; align-content: center; }
  @media (max-width: 420px), (800px < width <= 1080px) {
    .button-row { grid-template-columns: minmax(0, 1fr); }
  }
</style>
