<script lang="ts">
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // A thick wooden disc standing on the tile, tipped toward the viewer so its number stays easy to read.
  let { token, blocked = false, rolled = false }: { token: number; blocked?: boolean; rolled?: boolean } = $props();
  const pips = $derived(6 - Math.abs(7 - token));
</script>

<g class="number-token" class:hot={token === 6 || token === 8} class:blocked class:rolled shape-rendering="crispEdges" pointer-events="none">
  <ellipse class="shade" cx="5" cy="9" rx="18" ry="7" />
  <path class="side" d="M-10 -7H10v2h4v4h3v10h-3v4h-4v3h-20v-3h-4v-4h-3v-10h3v-4h4Z" />
  <path class="grain" d="M-10 12H10v1H-10ZM-14 8h4v1h-4ZM10 8h4v1h-4ZM-17 4h3v1h-3ZM14 4h3v1h-3Z" />
  <path class="edge" d="M-10 -15H10v2h4v4h3v13h-3v4h-4v3h-20v-3h-4v-4h-3v-13h3v-4h4Z" />
  <path class="rim" d="M-9 -14H9v2h4v4h3v11h-3v4h-4v3h-18v-3h-4v-4h-3v-11h3v-4h4Z" />
  <path class="face" d="M-9 -13H9v2h4v4h2v9h-2v4h-4v3h-18v-3h-4v-4h-2v-9h2v-4h4Z" />
  <path class="lit" d="M-9 -13H9v1H-9ZM-13 -11h4v1h-4ZM-15 -7h2v1h-2Z" />
  <svg x="-13" y="-10" width="26" height="14"><PixelWord text={String(token)} /></svg>
  {#each Array(pips) as _, i (i)}
    <rect x={i * 4 - (pips - 1) * 2 - 1} y="5.5" width="2" height="2" fill="currentColor" />
  {/each}
</g>

<style>
  .number-token { color: var(--px-bark); }
  .hot { color: var(--px-red); }
  .number-token :global(.pixel-word) { width: 100%; height: 100%; }
  .shade { fill: var(--px-ink); opacity: .34; }
  .side { fill: #5e3d29; }
  .grain { fill: #3c261d; }
  .edge { fill: var(--px-bark); }
  .rim { fill: var(--px-tan); }
  .face { fill: var(--px-ivory); }
  .lit { fill: #fffaea; }
  .blocked .rim { fill: var(--px-arcane-glow); }
  .blocked .edge { fill: var(--px-arcane); }
  .rolled { animation: token-bounce 480ms steps(6, end) 2; }
  @keyframes token-bounce { 50% { translate: 0 -12px; } }
</style>
