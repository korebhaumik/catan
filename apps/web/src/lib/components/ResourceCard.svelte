<script lang="ts">
  import type { Resource } from '@catan/game-engine';
  import CountDisplay from '$lib/ui/CountDisplay.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  let { resource, count, selected = false, disabled = false, onclick }: {
    resource: Resource;
    count?: number;
    selected?: boolean;
    disabled?: boolean;
    onclick?: () => void;
  } = $props();

  const info = $derived(`${resourceLabels[resource]}${count === undefined ? '' : `: ${count}`}`);
  const wideArt = $derived(resource === 'wood' || resource === 'sheep');
  const marks = {
    wood: 'M1 0h5v1h1v5H6v1H1V6H0V1h1zm1 2v3h3V2zM3 3h1v1H3z',
    sheep: 'M2 0h3v1h1v1h1v3H6v1H5v1H2V6H1V5H0V2h1V1h1z',
  };
  const mark = $derived(resource === 'wood' || resource === 'sheep' ? marks[resource] : undefined);
</script>

{#snippet face()}
  <div class="card-sky" class:wide-art={wideArt}>
    <PixelSprite name={resource} variant="card" scale={wideArt ? 1 : 2.5} size={resource === 'brick' ? 40 : undefined} />
    {#if mark}
      <svg class="resource-mark" width="9" height="9" viewBox="-1 -1 9 9" shape-rendering="crispEdges" aria-hidden="true">
        <path d={mark} fill-rule="evenodd" />
      </svg>
    {/if}
  </div>
  <span class="card-label">{resourceLabels[resource]}</span>
  {#if count !== undefined}
    <span class="card-count" class:empty={count === 0}><CountDisplay value={count} /></span>
  {/if}
{/snippet}

{#if onclick}
  <button class="resource-card" data-resource={resource} type="button" aria-label={info}
    aria-pressed={selected} {disabled} {onclick} title={info}>
    {@render face()}
  </button>
{:else}
  <div class="resource-card" data-resource={resource} role="img" aria-label={info} title={info}>
    {@render face()}
  </div>
{/if}

<style>
  .resource-card {
    --card-ground: var(--px-forest); --card-light: var(--px-leaf);
    position: relative; display: grid; grid-template-rows: 44px auto; align-items: center;
    width: 66px; min-width: 0; height: 72px; color: var(--px-bark); padding: 4px;
    background: var(--px-paper); border: 2px solid var(--px-ink);
    box-shadow: inset 2px 2px var(--px-ivory), inset -2px -2px var(--px-tan), 2px 4px var(--px-ink);
  }
  [data-resource='brick'] { --card-ground: var(--px-red); --card-light: var(--px-clay); }
  [data-resource='sheep'] { --card-ground: var(--px-leaf); --card-light: var(--px-grass); }
  [data-resource='wheat'] { --card-ground: var(--px-amber); --card-light: var(--px-gold); }
  [data-resource='ore'] { --card-ground: var(--px-slate); --card-light: var(--px-stone); }
  .card-sky {
    position: relative; display: grid; place-items: center; height: 100%; overflow: hidden;
    background: var(--card-ground); border: 1px solid var(--px-bark);
    box-shadow: inset 0 9px var(--card-light), inset 0 -8px #17232a44;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Cpath fill='%23fff0cc' opacity='.27' d='M1 1h2v1H1zM6 6h1v1H6z'/%3E%3C/svg%3E");
  }
  .wide-art :global(.pixel-sprite) { position: absolute; left: 50%; top: 50%; translate: -50% -50%; }
  .resource-mark { display: none; position: absolute; left: 0; top: 0; background: var(--px-ink); fill: var(--px-ivory); }
  :global([data-palette='patterns']) .resource-mark { display: block; }
  .card-label { font: 800 9px var(--font-label); text-transform: uppercase; letter-spacing: .04em; line-height: 1; }
  .card-count {
    position: absolute; right: -5px; bottom: -4px; min-width: 21px; padding: 2px 3px;
    text-align: center; color: var(--px-ink); background: var(--px-gold);
    border: 2px solid var(--px-ink); font: 850 12px/1.1 var(--font-label);
  }
  .card-count.empty { background: var(--px-paper); }
  .resource-card:hover, .resource-card:focus-visible { transform: translateY(-4px); z-index: 1; }
  button[aria-pressed='true'] { outline: 2px solid var(--px-gold); outline-offset: 1px; }
  button:active { transform: translateY(2px); }
  @media (max-width: 450px) {
    .resource-card { width: 52px; height: 64px; grid-template-rows: 38px auto; padding: 3px; }
    .card-sky:not(.wide-art) :global(.pixel-sprite) { width: 33px; height: 33px; }
    .card-label { font-size: 8px; }
  }
</style>
