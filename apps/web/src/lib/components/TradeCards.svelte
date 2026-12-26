<script lang="ts">
  import { RESOURCES, type ResourceMap } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { anyCardLabel, resourceLabels } from '$lib/ui/presentation';

  /** One side of a deal. `any` counts the cards left open as "?". */
  let { resources, any = 0, scale = 1.3 }: { resources: ResourceMap; any?: number; scale?: number } = $props();
</script>

{#each RESOURCES.filter((resource) => resources[resource] > 0) as resource (resource)}
  <span class="card" title={`${resources[resource]} ${resourceLabels[resource]}`}>
    <b>{resources[resource]}</b><PixelSprite name={resource} {scale} label={resourceLabels[resource]} />
  </span>
{/each}
{#if any}
  <span class="card" title={`${any} of any card`}><b>{any}</b><PixelSprite name="anyCard" scale={scale * 1.25} label={anyCardLabel} /></span>
{/if}

<style>
  .card { display: inline-flex; align-items: center; gap: 3px; font-size: var(--small); }
</style>
