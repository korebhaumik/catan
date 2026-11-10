<script lang="ts">
  import type { DevCardType } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { devCards } from '$lib/ui/presentation';

  let { type }: { type: DevCardType } = $props();
  const marks = {
    knight: 'M3 0h1v3h3v1H4v3H3V4H0V3h3z',
    roadBuilding: 'M5 0h2v2H5v2H3v2H1v1H0V5h1V3h2V1h2z',
    yearOfPlenty: 'M1 0h4v2H3v2h3V3h1v2H6v1H5v1H2V6H1V5H0V1h1z',
    monopoly: 'M1 0h5v2H1zm0 3h5v1H1zm0 2h5v2H1z',
    victoryPoint: 'M0 1h1v1h2V0h1v2h2V1h1v4H0zm1 5h5v1H1z',
  };
</script>

<div class="dev-art" data-dev={type}>
  <PixelSprite name={devCards[type].art} variant="card" scale={2} />
  <svg class="dev-mark" width="11" height="11" viewBox="-2 -2 11 11" shape-rendering="crispEdges" aria-hidden="true">
    <path d={marks[type]} />
  </svg>
</div>

<style>
  .dev-art {
    position: relative; display: grid; place-items: center; width: 100%; height: 76px; overflow: hidden;
    border: 2px solid var(--px-bark); background: var(--px-slate);
    box-shadow: inset 0 6px color-mix(in srgb, transparent, var(--px-ivory) 9%),
      inset 0 -7px color-mix(in srgb, transparent, var(--px-ink) 20%);
  }
  .dev-art[data-dev='roadBuilding'] { background: color-mix(in srgb, var(--px-tan) 80%, var(--px-bark)); }
  .dev-art[data-dev='yearOfPlenty'] { background: var(--px-forest); }
  .dev-art[data-dev='monopoly'] { background: var(--px-violet); }
  .dev-art[data-dev='victoryPoint'] { background: color-mix(in srgb, var(--px-red) 85%, var(--px-bark)); }
  .dev-mark { display: none; position: absolute; top: 0; left: 0; fill: var(--px-ivory); background: var(--px-ink); }
  :global([data-palette='patterns']) .dev-mark { display: block; }
</style>
