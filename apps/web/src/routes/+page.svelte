<script lang="ts">
  import { BOARD_MAPS, defaultBoardMap, DEFAULT_TABLE_SIZE, supportsBoardMap, type TableSize } from '@catan/game-engine';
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
  let options = $state<VoyageOptions>({ rules: voyageRules(), mapId: undefined, seed: '', turnSeconds: DEFAULT_LOCAL_TURN_SECONDS });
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
  <div class="pixel-label voyage"><PixelSprite name="ship" scale={1.2} /> Local voyage</div>
  <h2>Chart a new game</h2>
  <p class="intro">{BOARD_MAPS[localOptions.mapId ?? defaultBoardMap(playerCount)].name} map · First to {options.rules.victoryPoints} victory points.</p>

  <form onsubmit={(event) => { event.preventDefault(); void startLocalGame(); }}>
    <label class="field"><span class="pixel-label">Your name</span><input name="name" bind:value={name} maxlength="18" placeholder="Player" /></label>
    <PortraitPicker disabled={!ready} />
    <TableSizePicker bind:value={playerCount} disabled={!ready} />

    <PixelButton icon="compass" disabled={!ready} aria-haspopup="dialog" onclick={() => optionsOpen = true}>Board &amp; bot options</PixelButton>
    <PixelButton type="submit" primary icon="ship" disabled={!ready || starting}>{starting ? 'Setting sail…' : 'Start local game'}</PixelButton>
    <a class="btn" href={`/online?name=${encodeURIComponent(name.trim() || 'Player')}`}>Play online <span aria-hidden="true">→</span></a>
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
  .voyage { display: flex; align-items: center; gap: 8px; }
  h2 { font-weight: 900; font-size: clamp(25px, 2.6vw, 37px); letter-spacing: -.045em; line-height: 1.1; margin-top: 7px; }
  .intro { color: var(--muted); margin: 8px 0 16px; }
  form, .field { display: grid; gap: 9px; }
  form { gap: 12px; }
  .field { gap: 5px; }
  input { width: 100%; }
  form > :global(.btn) { min-height: 42px; }
</style>
