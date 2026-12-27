<script lang="ts">
  import type { PlayerColor, Resource } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import PixelSprite from './PixelSprite.svelte';
  import PixelWord from './PixelWord.svelte';
  import { resourceFaces } from './resourceFaces';
  import { pieceStyle } from './pieces';

  // The trade sign of a port, centred on its dock. The frame takes the owner's color once claimed.
  let { ratio, resource, color, gained = false }: {
    ratio: 2 | 3; resource?: Resource; color?: PlayerColor; gained?: boolean;
  } = $props();
  const anyCargo: Resource[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const cargoColor: Record<Resource, string> = {
    wood: 'var(--px-forest)', brick: 'var(--px-clay)', sheep: 'var(--px-grass)', wheat: 'var(--px-amber)', ore: 'var(--px-stone)',
  };
</script>

<!-- What the port trades comes first: the same art as the resource card, over a large ratio. -->
<g class="sign" class:claimed={!!color} pointer-events="auto" shape-rendering="crispEdges" style={color ? pieceStyle(color) : undefined}>
  <title>{`Trade ${ratio} ${resource ? resourceLabels[resource] : 'matching cards'} for any 1 card · ${color ? 'Claimed' : 'Unclaimed'}`}</title>
  <path d="M-24 -33h48v2h2v54h-2v2h-48v-2h-2v-54h2Z" fill="var(--px-ink)" />
  <path class="frame" d="M-24 -31h48v54h-48Z" />
  {#if resource}
    <image href={resourceFaces[resource]} x="-21" y="-28" width="42" height="32" preserveAspectRatio="xMidYMid slice" />
  {:else}
    <path d="M-21 -28h42v24h-42Z" fill="var(--px-paper)" />
    <path d="M-7 -26h14v11h-5v4h-5v-7h5v-3h-4v3h-5ZM-3 -9h5v4h-5Z" fill="var(--px-ink)" />
    {#each anyCargo as cargo, index}
      <rect x={-21 + index * 8.4} y="-4" width="8.4" height="8" fill={cargoColor[cargo]} />
    {/each}
  {/if}
  <path d="M-21 6h42v14h-42Z" fill="var(--px-ink)" />
  <svg x="-17" y="7.5" width="34" height="11"><PixelWord text={`${ratio}:1`} /></svg>
</g>
{#if gained}
  <g class="ratio-gain" aria-hidden="true">
    <path d="M-23 -56h46v18h-46Z" fill="var(--px-ink)" />
    <path d="M-21 -54h42v14h-42Z" fill="var(--px-gold)" />
    <svg x={resource ? -17 : -12} y="-52" width="24" height="10"><PixelWord text={`${ratio}:1`} /></svg>
    {#if resource}<PixelSprite name={resource} scale={.8} x={7} y={-54} />{/if}
  </g>
{/if}

<style>
  .sign { color: var(--px-ivory); }
  .sign image { image-rendering: pixelated; }
  .frame { fill: var(--px-tan); }
  .claimed .frame { fill: var(--px-piece); }
  .ratio-gain { color: var(--px-ink); animation: float .65s steps(5, end) both; }
  :is(.sign, .ratio-gain) :global(.pixel-word) { width: 100%; height: 100%; }
  @keyframes float { 65% { opacity: 1; } to { translate: 0 -10px; opacity: 0; } }
  :global([data-motion='reduced']) .ratio-gain { animation: none; }
  @media (prefers-reduced-motion: reduce) { .ratio-gain { animation: none; } }
</style>
