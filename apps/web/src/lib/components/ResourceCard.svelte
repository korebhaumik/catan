<script lang="ts">
  import type { Resource } from '@catan/game-engine';
  import CountDisplay from '$lib/ui/CountDisplay.svelte';
  import lumberFace from '$lib/sprites/resources/lumber.png';
  import brickFace from '$lib/sprites/resources/brick.png';
  import woolFace from '$lib/sprites/resources/wool.png';
  import grainFace from '$lib/sprites/resources/grain.png';
  import oreFace from '$lib/sprites/resources/ore.png';
  import { resourceLabels } from '$lib/ui/presentation';

  let { resource, count, selected = false, disabled = false, onclick }: {
    resource: Resource;
    count?: number;
    selected?: boolean;
    disabled?: boolean;
    onclick?: () => void;
  } = $props();

  const info = $derived(`${resourceLabels[resource]}${count === undefined ? '' : `: ${count}`}`);
  const faces: Record<Resource, string> = { wood: lumberFace, brick: brickFace, sheep: woolFace, wheat: grainFace, ore: oreFace };
  const marks = {
    wood: 'M1 0h5v1h1v5H6v1H1V6H0V1h1zm1 2v3h3V2zM3 3h1v1H3z',
    sheep: 'M2 0h3v1h1v1h1v3H6v1H5v1H2V6H1V5H0V2h1V1h1z',
  };
  const mark = $derived(resource === 'wood' || resource === 'sheep' ? marks[resource] : undefined);
</script>

{#snippet face()}
  <div class="card-sky">
    <img class="card-art" src={faces[resource]} alt="" draggable="false" />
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
  /* Low-res illustrations scaled up crisp. Cards cover their window; the desktop hand switches to contain,
     and these colours, sampled from each image's edges, continue its top and bottom bands. */
  .card-sky { --sky-top: #44824f; --sky-bottom: #27523e; position: relative; height: 100%; overflow: hidden; border: 2px solid var(--px-bark); background: linear-gradient(var(--sky-top) 50%, var(--sky-bottom) 50%); }
  [data-resource='brick'] .card-sky { --sky-top: #c46138; --sky-bottom: #793630; }
  [data-resource='sheep'] .card-sky { --sky-top: #76a74e; --sky-bottom: #3e6d41; }
  [data-resource='wheat'] .card-sky { --sky-top: #f3cb66; --sky-bottom: #966829; }
  [data-resource='ore'] .card-sky { --sky-top: #7a8d93; --sky-bottom: #3c4e58; }
  .card-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; pointer-events: none; user-select: none; }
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
    .card-label { font-size: 8px; }
  }
</style>
