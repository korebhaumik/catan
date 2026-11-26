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
      <button type="button" class="portrait" {disabled} aria-label={label} title={label}
        aria-pressed={settings.portrait === index} style:--portrait-color={`var(--player-${color})`}
        onclick={() => settings.portrait = index}>
        <PixelSprite name={tableAvatar(color)} scale={2.75} />
        <span aria-hidden="true">{playerMarks[color]}</span>
      </button>
    {/each}
  </div>
</fieldset>

<style>
  fieldset { min-width: 0; }
  legend { margin-bottom: 6px; }
  .portraits { display: grid; grid-template-columns: repeat(6, minmax(0, 52px)); gap: 6px; }
  .portrait {
    position: relative; display: grid; place-items: center; aspect-ratio: 1; padding: 3px; overflow: hidden;
    background: var(--surface-sunk); border: 2px solid var(--px-ink);
    box-shadow: inset 0 0 0 1px var(--line-soft), inset 0 -3px 0 color-mix(in srgb, var(--portrait-color) 45%, transparent), var(--shadow-1);
    transition: transform var(--dur-1) var(--step-2), box-shadow var(--dur-1) var(--step-2);
  }
  .portrait :global(.pixel-sprite) { max-width: 100%; height: auto; }
  .portrait:hover:not(:disabled) { transform: translateY(-2px); box-shadow: inset 0 0 0 1px var(--line), inset 0 -3px 0 var(--portrait-color), var(--shadow-1); }
  .portrait[aria-pressed='true'] {
    background: var(--panel-3);
    box-shadow: inset 0 0 0 2px var(--px-gold), inset 0 -5px 0 var(--portrait-color), 0 0 0 2px var(--px-ink), 0 4px 0 var(--px-ink);
    transform: translateY(-2px);
  }
  .portrait span { position: absolute; bottom: 4px; right: 3px; padding: 0 3px; background: var(--px-ink); color: var(--portrait-color); font-size: 10px; line-height: 1.3; }
</style>
