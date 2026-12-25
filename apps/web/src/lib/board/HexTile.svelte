<script lang="ts">
  import type { Hex } from '@catan/game-engine';
  import { terrains } from '$lib/sprites/terrain';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // part="token" redraws only the number token, used to keep it in front of the robber.
  let { hex, radius, blocked = false, rolled = false, part = 'all' }: { hex: Hex; radius: number; blocked?: boolean; rolled?: boolean; part?: 'all' | 'token' } = $props();
  const art = $derived(terrains[hex.terrain][Math.abs(hex.q * 2 + hex.r) % 3]);
  const pips = $derived(hex.token === null ? 0 : 6 - Math.abs(7 - hex.token));
</script>

<g class={part === 'all' ? 'hex-tile' : 'token-overlay'} transform={`translate(${hex.x * radius} ${hex.y * radius})`} pointer-events={part === 'token' ? 'none' : undefined}>
  {#if part === 'all'}
  <title>{hex.terrain}{hex.token !== null ? ` · ${hex.token}` : ''}{blocked ? ' · blocked by the robber' : ''}</title>
  <g clip-path="url(#terrain-cut)">
    <svg class="terrain" data-terrain={hex.terrain} x={-Math.sqrt(3) * radius / 2} y={-radius} width={Math.sqrt(3) * radius} height={radius * 2}
      viewBox={`0 0 ${art.width} ${art.height}`} preserveAspectRatio="none" shape-rendering="crispEdges">
      {#each art.paths as path (path.fill)}<path fill={path.fill} d={path.d} />{/each}
    </svg>
    <use href="#hex-shape" fill="none" stroke="var(--px-ivory)" stroke-width="7" opacity=".22" transform="translate(0 3)" />
    <use href="#hex-shape" fill="none" stroke="var(--px-ink)" stroke-width="6" opacity=".25" transform="translate(0 -3)" />
  </g>
  <use href="#hex-shape" fill="none" stroke="var(--px-ink)" stroke-width="2" opacity=".72" />
  {#if blocked}
    <g class="curse" aria-hidden="true">
      <use href="#hex-shape" fill="var(--px-hex-shroud)" opacity=".5" />
      <use class="curse-edge" href="#hex-shape" fill="none" stroke="var(--px-arcane)" stroke-width="2" opacity=".6" transform="scale(.92)" />
    </g>
  {/if}
  {/if}
  {#if hex.token !== null}
    <g class:hot={hex.token === 6 || hex.token === 8} class:blocked class:rolled class="number-token" transform="translate(0 3)" shape-rendering="crispEdges">
      {#if blocked}
        <path class="aura" d="M-12 -21H12v4h5v6h4v18h-4v6h-5v4h-24v-4h-5v-6h-4v-18h4v-6h5Z" fill="var(--px-arcane)" opacity=".55" />
      {/if}
      <path d="M-10 -17H10v4h5v6h4v16h-4v6h-5v4h-20v-4h-5v-6h-4v-16h4v-6h5Z" fill="var(--px-bark)" opacity=".54" transform="translate(0 3)" />
      <path d="M-10 -17H10v4h5v6h4v14h-4v6h-5v4h-20v-4h-5v-6h-4v-14h4v-6h5Z" fill={blocked ? 'var(--px-arcane-glow)' : 'var(--px-tan)'} />
      <path d="M-9 -15H9v4h5v5h3v11h-3v6h-5v4h-18v-4h-5v-6h-3v-11h3v-5h5Z" fill="var(--px-ivory)" />
      <svg x="-13" y="-9" width="26" height="14"><PixelWord text={String(hex.token)} /></svg>
      {#each Array(pips) as _, i (i)}
        <rect x={i * 4 - (pips - 1) * 2 - 1} y="8" width="2" height="2" fill="currentColor" />
      {/each}
    </g>
  {/if}
</g>

<style>
  /* Evening light falls on the land only, never on number tokens. */
  :global(.evening) .terrain { filter: var(--evening-land); }
  :global(.evening) .terrain[data-terrain='field'] { filter: var(--evening-grain); }
  .number-token { color: var(--px-bark); }
  .hot { color: var(--px-red); }
  .number-token :global(.pixel-word) { width: 100%; height: 100%; }
  .rolled { animation: token-bounce 480ms steps(3, end) 2; }
  @keyframes token-bounce { 50% { translate: 0 -10px; } }
  /* The curse settles once the robber has landed. */
  .curse { animation: curse-in 320ms 560ms steps(4, end) backwards; }
  @keyframes curse-in { from { opacity: 0; } }
  .aura { animation: aura-pulse 2.4s steps(2, end) infinite; }
  @keyframes aura-pulse { 50% { opacity: .5; } }
  .curse-edge { animation: aura-pulse 2.4s steps(2, end) infinite; }
</style>
