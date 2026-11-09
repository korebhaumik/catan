<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { PlayerColor } from '@catan/game-engine';
  import LobbyShell from '$lib/components/LobbyShell.svelte';
  import GameOptionsModal from '$lib/components/GameOptionsModal.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { avatarName, playerMarks, portraitNames } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';
  import { DEFAULT_LOCAL_TURN_SECONDS, voyageRules, writeVoyageOptions, type VoyageOptions } from '$lib/game/voyageOptions';

  const settings = getSettings();
  const colors: PlayerColor[] = ['red', 'blue', 'white', 'orange'];
  let name = $state('Player');
  let playerCount = $state(4);
  let color = $state<PlayerColor>('red');
  let botNames = $state(['Ada', 'Boris', 'Cleo']);
  let options = $state<VoyageOptions>({ rules: voyageRules(), seed: '', turnSeconds: DEFAULT_LOCAL_TURN_SECONDS });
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
    const params = new URLSearchParams({ name: name.trim() || 'Player', players: String(playerCount), color });
    writeVoyageOptions(params, options);
    botNames.slice(0, playerCount - 1).forEach((bot, i) => params.set(`bot${i + 1}`, bot.trim()));
    try { await goto(`/play?${params}`); } finally { starting = false; }
  }
</script>

<svelte:head><title>Catan · The Island Table</title></svelte:head>

<LobbyShell>
  <div class="pixel-label voyage"><PixelSprite name="ship" scale={1.2} /> Local voyage</div>
  <h2>Chart a new game</h2>
  <p class="intro">Pick your crew and set sail. The first settler to {options.rules.victoryPoints} victory points wins.</p>

  <form onsubmit={(event) => { event.preventDefault(); void startLocalGame(); }}>
    <label class="field"><span class="pixel-label">Your name</span><input name="name" bind:value={name} maxlength="18" placeholder="Player" /></label>
    <fieldset>
      <legend class="pixel-label">Choose a portrait</legend>
      <div class="portraits">
        {#each portraitNames as portrait, index (portrait)}
          <button type="button" disabled={!ready} class="portrait btn" aria-label={portrait} title={portrait}
            aria-pressed={settings.portrait === index} onclick={() => settings.portrait = index}>
            <PixelSprite name={avatarName(index)} scale={2.5} />
          </button>
        {/each}
      </div>
    </fieldset>
    <div class="form-row">
      <fieldset>
        <legend class="pixel-label">Player color</legend>
        <div class="color-options">
          {#each colors as swatch (swatch)}
            <button type="button" disabled={!ready} class="color btn" aria-label={`${swatch} pieces`} title={`${swatch} pieces`}
              style:--swatch={`var(--player-${swatch})`} aria-pressed={color === swatch} onclick={() => color = swatch}>{playerMarks[swatch]}</button>
          {/each}
        </div>
      </fieldset>
      <fieldset>
        <legend class="pixel-label">Players</legend>
        <div class="count-options">
          {#each [3, 4] as count (count)}
            <button type="button" disabled={!ready} class="btn count" aria-label={`${count} players`} aria-pressed={playerCount === count} onclick={() => playerCount = count}>
              <PixelWord text={String(count)} />
            </button>
          {/each}
        </div>
      </fieldset>
    </div>

    <PixelButton icon="compass" disabled={!ready} aria-haspopup="dialog" onclick={() => optionsOpen = true}>Board &amp; bot options</PixelButton>
    <PixelButton type="submit" primary icon="ship" disabled={!ready || starting}>{starting ? 'Setting sail…' : 'Start local game'}</PixelButton>
    <a class="btn" href={`/online?name=${encodeURIComponent(name.trim() || 'Player')}`}>Play online <span aria-hidden="true">→</span></a>
  </form>
</LobbyShell>

{#if optionsOpen}
  <GameOptionsModal {options} bots={botNames.slice(0, playerCount - 1).map((name, index) => ({ id: String(index), name }))}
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
  legend { margin-bottom: 6px; }
  .portraits, .color-options, .count-options, .form-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .form-row { gap: 14px; justify-content: space-between; }
  .portrait { padding: 3px 4px 4px; width: 52px; height: 50px; background: var(--px-deep); }
  .btn[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--px-gold), 0 2px var(--px-ink); transform: none; }
  .color, .count { padding-inline: 0; width: 30px; min-height: 33px; }
  .color { color: var(--swatch); }
  .count { color: var(--px-gold); }
  form > :global(.btn) { min-height: 42px; }
</style>
