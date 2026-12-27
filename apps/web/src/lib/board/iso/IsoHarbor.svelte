<script lang="ts">
  import type { PlayerColor, Resource } from '@catan/game-engine';
  import HarborSign from '$lib/sprites/HarborSign.svelte';
  import { pieceMarks, pieceStyle } from '$lib/sprites/pieces';
  import { resourceLabels } from '$lib/ui/presentation';
  import type { TimeOfDay } from './art';
  import IsoSprite from './IsoSprite.svelte';

  // The dock is drawn under the pieces on the coast and the sign over them, so `part` picks one.
  let { part, side, ratio, resource, time, claim, patterned = false }: {
    part: 'dock' | 'sign'; side: number; ratio: 2 | 3; resource?: Resource; time: TimeOfDay; patterned?: boolean;
    claim?: { color: PlayerColor; kind: 'settlement' | 'city'; placing?: boolean };
  } = $props();
  // Signs keep clear of the two corners a player can build on. Ships anchor on the free side of the dock.
  const layout = [
    { sign: [10, -20], ship: [2, 24], bow: 'right' },
    { sign: [6, 27], ship: [38, -2], bow: 'right' },
    { sign: [-6, 27], ship: [-38, -2], bow: 'left' },
    { sign: [-10, -20], ship: [-2, 24], bow: 'left' },
    { sign: [-10, -31], ship: [-39, 5], bow: 'left' },
    { sign: [10, -31], ship: [39, 5], bow: 'right' },
  ] as const;
  const place = $derived(layout[side] ?? layout[0]);
  const label = $derived(`${ratio}:1 ${resource ? resourceLabels[resource] : 'Any resource'} port`);
</script>

{#if part === 'dock'}
  <g class="iso-dock" aria-hidden="true" pointer-events="none" style={claim ? pieceStyle(claim.color) : undefined}>
    <IsoSprite name={`harbor-${side}`} {time} />
    <g transform={`translate(${place.ship[0]} ${place.ship[1]})`}>
      <g class="ship"><IsoSprite name={`ship-${place.bow}${claim ? '-owned' : ''}`} {time} /></g>
    </g>
  </g>
{:else}
  <g class="harbor" role="img" aria-label={label} data-connected={claim ? 1 : 0} pointer-events="none">
    <g transform={`translate(${place.sign[0]} ${place.sign[1]})`}>
      <path class="post" d={side === 1 || side === 2 ? 'M-13 14h4v14h-4ZM9 14h4v14h-4Z' : 'M-13 12h4v16h-4ZM9 12h4v16h-4Z'} shape-rendering="crispEdges" />
      <g transform="scale(.8)">
        <HarborSign {ratio} {resource} color={claim?.color} gained={claim?.placing && claim.kind === 'settlement'} />
        {#if claim && patterned}<path d={pieceMarks[claim.color]} fill="var(--px-ink)" stroke="var(--px-ivory)" transform="translate(17 -24) scale(1.3)" />{/if}
      </g>
    </g>
  </g>
{/if}

<style>
  .post { fill: var(--px-bark); stroke: var(--px-ink); }
  .ship { animation: ride 3.2s steps(4, end) infinite alternate; }
  @keyframes ride { to { transform: translate(0, -2.4px) rotate(1.4deg); } }
  :global([data-motion='reduced']) .ship { animation: none; }
  @media (prefers-reduced-motion: reduce) { .ship { animation: none; } }
</style>
