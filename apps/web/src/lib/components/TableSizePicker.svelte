<script lang="ts">
  import { TABLE_SIZES, type TableSize } from '@catan/game-engine';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  let { value = $bindable(), disabled = false, label = 'Players' }: {
    value: TableSize;
    disabled?: boolean;
    label?: string;
  } = $props();
</script>

<fieldset>
  <legend class="pixel-label">{label}</legend>
  <div class="count-options">
    {#each TABLE_SIZES as count (count)}
      <button type="button" {disabled} class="btn count" aria-label={`${count} players`}
        aria-pressed={value === count} onclick={() => value = count}>
        <PixelWord text={String(count)} />
      </button>
    {/each}
  </div>
</fieldset>

<style>
  legend { margin-bottom: 6px; }
  .count-options { display: flex; flex-wrap: wrap; gap: 6px; }
  .count { padding-inline: 0; width: 30px; min-height: 33px; color: var(--px-gold); }
  .count[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--px-gold), 0 2px var(--px-ink); transform: none; }
</style>
