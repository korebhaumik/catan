<script lang="ts">
  import type { Hex } from '@catan/game-engine';
  import { terrains } from '$lib/sprites/terrain';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // part="token" redraws only the number token, used to keep it in front of the robber.
  let { hex, radius, blocked = false, part = 'all' }: { hex: Hex; radius: number; blocked?: boolean; part?: 'all' | 'token' } = $props();
  const art = $derived(terrains[hex.terrain][Math.abs(hex.q * 2 + hex.r) % 3]);
  const pips = $derived(hex.token === null ? 0 : 6 - Math.abs(7 - hex.token));
  // Chain links for a token the robber has captured: two strands from the upper
  // rim down to a padlock below the pips, clear of the number slot.
  const chain = (from: number, to: number) => Array.from({ length: 8 }, (_, i) => ({
    x: Math.round(from + (to - from) * i / 7) - 2,
    y: Math.round(-8 + 32 * i / 7) - 2,
  }));
  const strands = [chain(-20, -7), chain(20, 7)];
</script>

<g class={part === 'all' ? 'hex-tile' : 'token-overlay'} transform={`translate(${hex.x * radius} ${hex.y * radius})`} pointer-events={part === 'token' ? 'none' : undefined}>
  {#if part === 'all'}
  <title>{hex.terrain}{hex.token !== null ? ` · ${hex.token}` : ''}{blocked ? ' · blocked by the robber' : ''}</title>
  <g clip-path="url(#terrain-cut)">
    <svg x={-Math.sqrt(3) * radius / 2} y={-radius} width={Math.sqrt(3) * radius} height={radius * 2}
      viewBox={`0 0 ${art.width} ${art.height}`} preserveAspectRatio="none" shape-rendering="crispEdges">
      {#each art.paths as path (path.fill)}<path fill={path.fill} d={path.d} />{/each}
    </svg>
    <use href="#hex-shape" fill="none" stroke="var(--px-ivory)" stroke-width="7" opacity=".22" transform="translate(0 3)" />
    <use href="#hex-shape" fill="none" stroke="var(--px-ink)" stroke-width="6" opacity=".25" transform="translate(0 -3)" />
  </g>
  <use href="#hex-shape" fill="none" stroke="var(--px-ink)" stroke-width="2" opacity=".72" />
  {/if}
  {#if hex.token !== null}
    <g class:hot={hex.token === 6 || hex.token === 8} class:blocked class="number-token" transform="translate(0 3)" shape-rendering="crispEdges">
      <path d="M-10 -17H10v4h5v6h4v16h-4v6h-5v4h-20v-4h-5v-6h-4v-16h4v-6h5Z" fill="var(--px-bark)" opacity=".54" transform="translate(0 3)" />
      <path d="M-10 -17H10v4h5v6h4v14h-4v6h-5v4h-20v-4h-5v-6h-4v-14h4v-6h5Z" fill={blocked ? 'var(--px-coral)' : 'var(--px-tan)'} />
      <path d="M-9 -15H9v4h5v5h3v11h-3v6h-5v4h-18v-4h-5v-6h-3v-11h3v-5h5Z" fill="var(--px-ivory)" />
      <svg x="-13" y="-9" width="26" height="14"><PixelWord text={String(hex.token)} /></svg>
      {#each Array(pips) as _, i (i)}
        <rect x={i * 4 - (pips - 1) * 2 - 1} y="8" width="2" height="2" fill="currentColor" />
      {/each}
      {#if blocked}
        <g class="captured" aria-hidden="true">
          {#each strands as strand, s (s)}
            {#each strand as link, i (i)}
              <rect x={link.x - 1} y={link.y - 1} width="6" height="6" fill="var(--px-ink)" />
              <rect x={link.x} y={link.y} width="4" height="4" fill={i % 2 ? 'var(--px-stone)' : 'var(--px-snow)'} />
              <rect x={link.x + 1} y={link.y + 1} width="2" height="2" fill="var(--px-slate)" />
            {/each}
          {/each}
          <!-- Padlock: shackle, body, keyhole. -->
          <path d="M-5 17h10v2h2v6h-4v-4h-6v4h-4v-6h2Z" fill="var(--px-ink)" />
          <path d="M-4 18h8v1h1v6h-2v-4h-6v4h-2v-6h1Z" fill="var(--px-stone)" />
          <rect x="-8" y="23" width="16" height="12" fill="var(--px-ink)" />
          <rect x="-7" y="24" width="14" height="10" fill="var(--px-amber)" />
          <rect x="-7" y="24" width="14" height="2" fill="var(--px-gold)" />
          <rect x="-7" y="32" width="14" height="2" fill="var(--px-bark)" />
          <rect x="-1" y="27" width="2" height="2" fill="var(--px-ink)" />
          <rect x="-1" y="29" width="2" height="2" fill="var(--px-ink)" />
        </g>
      {/if}
    </g>
  {/if}
</g>

<style>
  .number-token { color: var(--px-bark); }
  .hot { color: var(--px-red); }
  .number-token :global(.pixel-word) { width: 100%; height: 100%; }
</style>
