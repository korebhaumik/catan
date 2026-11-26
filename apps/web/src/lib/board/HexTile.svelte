<script lang="ts">
  import type { Hex } from '@catan/game-engine';
  import { terrains } from '$lib/sprites/terrain';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // part="token" redraws only the number token, used to keep it in front of the robber.
  let { hex, radius, blocked = false, part = 'all' }: { hex: Hex; radius: number; blocked?: boolean; part?: 'all' | 'token' } = $props();
  const art = $derived(terrains[hex.terrain][Math.abs(hex.q * 2 + hex.r) % 3]);
  const pips = $derived(hex.token === null ? 0 : 6 - Math.abs(7 - hex.token));
  // The robber's curse: dark vines creep from four corners toward the token,
  // stopping short of it so the number stays readable.
  const vines = [-150, -30, 30, 150].map((degrees, v) => {
    const angle = degrees * Math.PI / 180;
    const ux = Math.cos(angle), uy = Math.sin(angle);
    return Array.from({ length: 18 }, (_, i) => {
      const r = (.92 - i * .03) * radius;
      const wave = Math.sin(i * .6 + v * 1.7) * 3.5;
      return { x: Math.round(ux * r - uy * wave) - 1, y: Math.round(uy * r + ux * wave) - 1, thorn: i % 5 === 2, side: i % 10 < 5 ? 1 : -1, ux, uy };
    });
  });
  const motes = [{ x: -22, y: 6, d: 0 }, { x: 21, y: -2, d: .5 }, { x: -12, y: 22, d: 1 }, { x: 14, y: 20, d: 1.5 }];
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
  {#if blocked}
    <g class="curse" aria-hidden="true" shape-rendering="crispEdges">
      <use href="#hex-shape" fill="var(--px-hex-shroud)" opacity=".42" />
      <use class="curse-edge" href="#hex-shape" fill="none" stroke="var(--px-arcane)" stroke-width="3" stroke-dasharray="6 6" opacity=".8" />
      {#each vines as vine, v (v)}
        {#each vine as bud (`${bud.x},${bud.y}`)}
          <rect x={bud.x - 1} y={bud.y - 1} width="5" height="5" fill="var(--px-hex-shroud)" />
        {/each}
        {#each vine as bud, i (i)}
          <rect x={bud.x} y={bud.y} width="3" height="3" fill={i % 4 === 0 ? '#6b3f91' : 'var(--px-arcane)'} />
          {#if bud.thorn}
            {@const tx = Math.round(bud.x - bud.uy * 5 * bud.side)}
            {@const ty = Math.round(bud.y + bud.ux * 5 * bud.side)}
            <rect x={tx - 1} y={ty - 1} width="4" height="4" fill="var(--px-hex-shroud)" />
            <rect x={tx} y={ty} width="2" height="2" fill="var(--px-arcane-glow)" />
          {/if}
        {/each}
        {@const tip = vine[vine.length - 1]}
        <rect x={tip.x - 1} y={tip.y - 1} width="5" height="5" fill="var(--px-arcane-glow)" class="vine-tip" />
      {/each}
    </g>
  {/if}
  {/if}
  {#if hex.token !== null}
    <g class:hot={hex.token === 6 || hex.token === 8} class:blocked class="number-token" transform="translate(0 3)" shape-rendering="crispEdges">
      {#if blocked}
        <path class="aura" d="M-12 -21H12v4h5v6h4v18h-4v6h-5v4h-24v-4h-5v-6h-4v-18h4v-6h5Z" fill="var(--px-arcane)" />
      {/if}
      <path d="M-10 -17H10v4h5v6h4v16h-4v6h-5v4h-20v-4h-5v-6h-4v-16h4v-6h5Z" fill="var(--px-bark)" opacity=".54" transform="translate(0 3)" />
      <path d="M-10 -17H10v4h5v6h4v14h-4v6h-5v4h-20v-4h-5v-6h-4v-14h4v-6h5Z" fill={blocked ? 'var(--px-arcane-glow)' : 'var(--px-tan)'} />
      <path d="M-9 -15H9v4h5v5h3v11h-3v6h-5v4h-18v-4h-5v-6h-3v-11h3v-5h5Z" fill="var(--px-ivory)" />
      <svg x="-13" y="-9" width="26" height="14"><PixelWord text={String(hex.token)} /></svg>
      {#each Array(pips) as _, i (i)}
        <rect x={i * 4 - (pips - 1) * 2 - 1} y="8" width="2" height="2" fill="currentColor" />
      {/each}
      {#if blocked}
        <g class="hex-ward" aria-hidden="true">
          {#each motes as mote, i (i)}
            <rect class="mote" x={mote.x} y={mote.y} width="2" height="2" fill="var(--px-arcane-glow)" style:animation-delay={`${mote.d}s`} />
          {/each}
        </g>
      {/if}
    </g>
  {/if}
</g>

<style>
  .number-token { color: var(--px-bark); }
  .hot { color: var(--px-red); }
  .number-token :global(.pixel-word) { width: 100%; height: 100%; }
  .aura { animation: aura-pulse 1.4s steps(2, end) infinite; }
  @keyframes aura-pulse { 50% { opacity: .45; } }
  .curse-edge { animation: curse-flow 1.2s steps(4, end) infinite; }
  @keyframes curse-flow { to { stroke-dashoffset: -12; } }
  .vine-tip { animation: aura-pulse 1.4s steps(2, end) infinite; }
  .mote { animation: mote-rise 2s steps(5, end) infinite; }
  @keyframes mote-rise { from { opacity: 0; } 30% { opacity: 1; } to { opacity: 0; transform: translateY(-14px); } }
</style>
