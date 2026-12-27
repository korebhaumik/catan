<script lang="ts">
  import type { PlayerColor, Resource } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import PixelSprite from './PixelSprite.svelte';
  import PixelSpan from './PixelSpan.svelte';
  import HarborSign from './HarborSign.svelte';
  import { pieceMarks, pieceStyle, type Point } from './pieces';

  type HarborClaim = { side: 0 | 1; color: PlayerColor; kind: 'settlement' | 'city'; placing?: boolean };

  let { dock, vertices, claim, ratio, resource, patterned = false }: {
    dock: Point; vertices: [Point, Point]; claim?: HarborClaim; ratio: 2 | 3; resource?: Resource;
    patterned?: boolean;
  } = $props();
  const seaward = $derived.by(() => {
    const x = dock.x - (vertices[0].x + vertices[1].x) / 2;
    const y = dock.y - (vertices[0].y + vertices[1].y) / 2;
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  });
  const berth = $derived({
    // Beside the sign, on the side away from the island.
    x: seaward.x < -.1 ? -36 : 36,
    y: Math.round(seaward.y * 18),
  });
  const label = $derived(`${ratio}:1 ${resource ? resourceLabels[resource] : 'Any resource'} port`);
</script>

<g class="harbor" role="img" aria-label={label} data-connected={claim ? 1 : 0} pointer-events="none">
  {#each vertices as point, index}
    {@const connection = claim?.side === index ? claim : undefined}
    <g style={connection ? pieceStyle(connection.color) : undefined}>
      <PixelSpan a={dock} b={point} kind={connection?.kind === 'city' ? 'city' : connection ? 'pier' : 'rope'}
        placing={connection?.placing} />
      {#if connection?.placing}
        <g transform={`translate(${(dock.x + point.x) / 2} ${(dock.y + point.y) / 2})`}>
          <g class="dust"><PixelSprite name="smoke" scale={1.25} x={-5} y={-8} /></g>
        </g>
      {/if}
      {#if !connection}
        <PixelSprite name="mooring" scale={1.3} x={point.x - 4.55} y={point.y - 3.9} />
      {:else}
        {@const x = dock.x * .56 + point.x * .44}
        {@const y = dock.y * .56 + point.y * .44}
        <g transform={`translate(${x} ${y})`} shape-rendering="crispEdges">
          <path d="M-1 -9h2V3h-2Z" fill="var(--px-ink)" />
          <path class="pennant" d="M1 -9h8v2H7v2H1Z" fill="var(--px-piece)" />
          {#if patterned}<path d={pieceMarks[connection.color]} fill="var(--px-ink)" transform="translate(4 -7) scale(.55)" />{/if}
          {#if connection.kind === 'city'}<path d="M-7 -4h5v6h-5Z" fill="var(--px-ink)" /><rect x="-6" y="-3" width="3" height="4" fill="var(--px-gold)" />{/if}
        </g>
      {/if}
    </g>
  {/each}
  <g transform={`translate(${dock.x} ${dock.y})`}>
    <path d={`M0 0H${berth.x / 2}V${berth.y}H${berth.x}`} stroke="var(--px-tan)" stroke-width="2"
      fill="none" shape-rendering="crispEdges" />
    <g transform={`translate(${berth.x} ${berth.y})`}>
      <g class="ship" style={claim ? pieceStyle(claim.color) : undefined}>
        <PixelSprite name={claim ? 'harborShip' : 'ship'} scale={1.75} x={-13} y={-18} />
      </g>
    </g>
    <PixelSprite name="harborDeck" scale={1.8} x={-18} y={-15} />
    <HarborSign {ratio} {resource} color={claim?.color} gained={claim?.placing && claim.kind === 'settlement'} />
  </g>
</g>

<style>
  .harbor[data-connected='1'] .ship { animation: bob 2.4s steps(3, end) infinite alternate; }
  .pennant { animation: flutter .8s steps(2, end) infinite alternate; }
  .dust { animation: float .45s steps(4, end) both; }
  @keyframes bob { to { translate: 0 -3px; } }
  @keyframes flutter { to { translate: 0 1px; } }
  @keyframes float { 65% { opacity: 1; } to { translate: 0 -10px; opacity: 0; } }
  :global([data-motion='reduced']) .harbor :is(.ship, .pennant, .dust) { animation: none; }
  :global([data-motion='reduced']) .dust { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .harbor :is(.ship, .pennant, .dust) { animation: none; }
    .dust { display: none; }
  }
</style>
