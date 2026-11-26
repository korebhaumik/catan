<script lang="ts">
  import { COSTS, RESOURCES } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  const costs = [
    { name: 'Road', art: 'road', cost: COSTS.road },
    { name: 'Settlement', art: 'settlement', cost: COSTS.settlement },
    { name: 'City', art: 'city', cost: COSTS.city },
    { name: 'Dev card', art: 'devBack', cost: COSTS.devCard },
  ] as const;
</script>

<details class="panel frame-corners parchment" open>
  <summary><PixelSprite name="book" scale={1.3} /> <PixelWord text="BUILD COSTS" /><span class="sr-only">Building costs</span></summary>
  <dl>
    {#each costs as build (build.name)}
      <div>
        <dt><PixelSprite name={build.art} size={14} /> {build.name}</dt>
        <dd>
          {#each RESOURCES.filter((resource) => build.cost[resource]) as resource (resource)}
            <span title={`${build.cost[resource]} ${resourceLabels[resource]}`}>
              <PixelSprite name={resource} scale={1} label={resourceLabels[resource]} />
              {#if build.cost[resource] > 1}<b>{build.cost[resource]}</b>{/if}
            </span>
          {/each}
        </dd>
      </div>
    {/each}
  </dl>
</details>

<style>
  details { padding: 10px 12px; }
  summary { display: flex; align-items: center; gap: 6px; font-weight: 800; line-height: 1.4; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: ''; margin-left: auto; width: 8px; height: 5px; background: var(--px-bark); clip-path: polygon(0 0, 100% 0, 50% 100%); transition: rotate var(--dur-1) var(--step-2); }
  details:not([open]) summary::after { rotate: -90deg; }
  summary :global(.pixel-word) { margin-left: 3px; height: 8px; }
  dl { margin: 8px 0 0; }
  dl div { display: flex; justify-content: space-between; align-items: center; gap: 4px; border-top: 1px dashed #51342755; padding: 5px 0; }
  dt { font-weight: 800; font-size: var(--small); }
  dd, dd span { display: flex; align-items: center; gap: 1px; }
  dd b { font: 800 10px var(--font-label); }
</style>
