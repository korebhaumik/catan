<script lang="ts">
  import { RESOURCES, type ResourceMap } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  let { bank, devCardsRemaining }: { bank: ResourceMap; devCardsRemaining?: number } = $props();
  const headingId = $props.id();
</script>

<section class="panel frame-corners parchment" aria-labelledby={headingId}>
  <h3 id={headingId} class="pixel-label"><PixelSprite name="ship" scale={1.2} /> Bank inventory</h3>
  <dl>
    {#each RESOURCES as resource (resource)}
      <div>
        <dt><PixelSprite name={resource} size={14} /> {resourceLabels[resource]}</dt>
        <dd>{bank[resource]}</dd>
      </div>
    {/each}
    {#if devCardsRemaining !== undefined}
      <div>
        <dt><PixelSprite name="devBack" size={14} /> Dev cards</dt>
        <dd>{devCardsRemaining}</dd>
      </div>
    {/if}
  </dl>
</section>

<style>
  section { padding: 10px 12px; }
  h3 { display: flex; align-items: center; gap: 6px; color: var(--px-bark); }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 90px), 1fr)); gap: 0 10px; margin: 8px 0 0; }
  dl div { display: flex; justify-content: space-between; align-items: center; gap: 4px; border-top: 1px dashed #51342755; padding: 5px 0; }
  dt { display: flex; align-items: center; gap: 4px; font-size: var(--small); }
  dd { font: 800 12px var(--font-label); font-variant-numeric: tabular-nums; }
</style>
