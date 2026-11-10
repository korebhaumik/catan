<script lang="ts">
  import { PORTRAIT_COLORS } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { playerMarks, portraitNames, tableAvatar } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';

  let { disabled = false }: { disabled?: boolean } = $props();
  const settings = getSettings();
</script>

<fieldset>
  <legend class="pixel-label">Choose a portrait</legend>
  <div class="portraits">
    {#each PORTRAIT_COLORS as color, index (color)}
      {@const label = `${portraitNames[index]} · ${color} pieces`}
      <button type="button" class="btn portrait" {disabled} aria-label={label} title={label}
        aria-pressed={settings.portrait === index} style:--portrait-color={`var(--player-${color})`}
        onclick={() => settings.portrait = index}>
        <PixelSprite name={tableAvatar(color)} scale={2.75} />
        <span aria-hidden="true">{playerMarks[color]}</span>
      </button>
    {/each}
  </div>
</fieldset>

<style>
  legend { margin-bottom: 6px; }
  .portraits { display: flex; flex-wrap: wrap; gap: 6px; }
  .portrait { position: relative; padding: 3px; width: 52px; height: 52px; background: var(--px-deep); }
  .portrait[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--px-gold), 0 2px var(--px-ink); transform: none; }
  .portrait span { position: absolute; bottom: 2px; right: 2px; padding: 0 3px; background: var(--px-ink); color: var(--portrait-color); font-size: 10px; }
</style>
