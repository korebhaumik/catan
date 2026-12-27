<script lang="ts">
  import { ISO_PIXEL, isoArt, type TimeOfDay } from './art';

  // One baked picture, placed by the point it stands on. Set `pieceStyle` on a parent to color owned pieces.
  // `outlined` draws a light rim, which sets a piece off from busy ground. A parent can recolor it with `--rim`.
  let { name, time, x = 0, y = 0, outlined = false }: { name: string; time: TimeOfDay; x?: number; y?: number; outlined?: boolean } = $props();
  const art = $derived(isoArt(name, time));
  const place = $derived(art && `translate(${x + art.left} ${y + art.top}) scale(${ISO_PIXEL})`);
</script>

{#if art}
  {#if outlined && art.rim}<path class="rim-edge" d={art.rim} transform={place} />{/if}
  {#if art.tint}
    <path d={art.tint} fill="var(--px-piece)" shape-rendering="crispEdges" transform={place} />
  {/if}
  <image href={art.href} x={x + art.left} y={y + art.top} width={art.width} height={art.height} preserveAspectRatio="none" />
  <!-- Over the picture, so the building's own shadow does not darken it. -->
  {#if outlined && art.rim}<path class="rim" data-quick-loop d={art.rim} shape-rendering="crispEdges" transform={place} />{/if}
{/if}

<style>
  .rim { fill: var(--rim, var(--px-ivory)); opacity: .72; animation: rim-glow 1.4s ease-in-out infinite alternate; animation-delay: var(--glow, 0ms); }
  .rim-edge { fill: none; stroke: var(--px-ink); stroke-width: 3; opacity: .45; }
  /* A slow, even glow and dim, drawn about 30 times a second (`stepLoops.ts`). It never goes out.
     Global because `IsoScene` lights its road outlines with it too. */
  @keyframes -global-rim-glow { from { opacity: .95; } to { opacity: .2; } }
</style>
