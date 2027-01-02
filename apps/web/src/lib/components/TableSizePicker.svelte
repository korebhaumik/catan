<script lang="ts">
  import { TABLE_SIZES, type TableSize } from '@catan/game-engine';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  let { value = $bindable(), disabled = false, label = 'Players', fill = false }: {
    value: TableSize;
    disabled?: boolean;
    label?: string;
    /** Stretch the sizes across the available width. */
    fill?: boolean;
  } = $props();
</script>

<fieldset>
  <legend class="pixel-label">{label}</legend>
  <div class="segmented count-options" class:fill>
    {#each TABLE_SIZES as count (count)}
      <button type="button" {disabled} class="count" aria-label={`${count} players`}
        aria-pressed={value === count} onclick={() => value = count}>
        <PixelWord text={String(count)} />
      </button>
    {/each}
  </div>
</fieldset>

<style>
  fieldset { min-width: 0; }
  legend { margin-bottom: 6px; }
  .count-options { width: fit-content; height: var(--control-h); }
  .count { flex: none; width: 38px; min-height: 0; color: var(--px-gold); }
  .fill { width: 100%; }
  .fill .count { flex: 1; }
  .count :global(.pixel-word) { height: 11px; }
</style>
