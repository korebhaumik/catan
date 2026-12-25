<script lang="ts">
  import { RESOURCES, type ResourceMap } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  let { bank, devCardsRemaining }: { bank: ResourceMap; devCardsRemaining?: number } = $props();
  const headingId = $props.id();
</script>

<section class="plate" aria-labelledby={headingId}>
  <h3 id={headingId}><PixelSprite name="ship" scale={1.2} /> Bank inventory</h3>
  <dl>
    {#each RESOURCES as resource (resource)}
      <div title={`${bank[resource]} ${resourceLabels[resource]} in the bank`}>
        <dt><PixelSprite name={resource} size={16} /><span class="sr-only">{resourceLabels[resource]}</span></dt>
        <dd>{bank[resource]}</dd>
      </div>
    {/each}
    {#if devCardsRemaining !== undefined}
      <div title={`${devCardsRemaining} development cards left`}>
        <dt><PixelSprite name="devBack" size={16} /><span class="sr-only">Dev cards</span></dt>
        <dd>{devCardsRemaining}</dd>
      </div>
    {/if}
  </dl>
</section>

<style>
  section { padding: 8px 12px 10px; }
  h3 { display: flex; align-items: center; gap: 6px; color: var(--muted); font: 750 var(--small)/1.3 var(--font-body); }
  dl { display: flex; justify-content: space-between; margin: 7px 0 0; }
  dl div { display: grid; justify-items: center; gap: 2px; }
  dt { line-height: 1; }
  dd { font: 800 12px var(--font-label); font-variant-numeric: tabular-nums; }
</style>
