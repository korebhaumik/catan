<script lang="ts">
  import type { Hex } from '@catan/game-engine';
  import { terrains } from '$lib/sprites/terrain';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // part="token" redraws only the number token, used to keep it in front of the robber.
  let { hex, radius, blocked = false, part = 'all' }: { hex: Hex; radius: number; blocked?: boolean; part?: 'all' | 'token' } = $props();
  const art = $derived(terrains[hex.terrain][Math.abs(hex.q * 2 + hex.r) % 3]);
  const pips = $derived(hex.token === null ? 0 : 6 - Math.abs(7 - hex.token));
  // The robber's curse: a binding circle around the token, fed by four energy
  // tendrils that curl in from the tile's side corners. Everything is snapped
  // to a 2px grid so it reads as pixel art at board scale.
  const snap = (n: number) => Math.round(n / 2) * 2;
  const RING = 28, CY = 4;
  const ring = (() => {
    const seen = new Set<string>(), cells: { x: number; y: number }[] = [];
    for (let a = 0; a < 360; a += 2) {
      const x = snap(Math.cos(a * Math.PI / 180) * RING) - 1, y = snap(Math.sin(a * Math.PI / 180) * RING) + CY - 1;
      if (!seen.has(`${x},${y}`)) { seen.add(`${x},${y}`); cells.push({ x, y }); }
    }
    return cells;
  })();
  const runes = [30, 90, 150, 210, 330].map((a) => ({
    x: Math.round(Math.cos(a * Math.PI / 180) * RING), y: Math.round(Math.sin(a * Math.PI / 180) * RING) + CY, d: a / 300,
  }));
  const tendrils = (() => {
    const half = Math.sqrt(3) * radius / 2;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const from = { x: sx * (half - 7), y: sy * (radius / 2 - 4) };
      const angle = Math.atan2(from.y - CY, from.x);
      const to = { x: Math.cos(angle + sx * sy * .5) * RING, y: Math.sin(angle + sx * sy * .5) * RING + CY };
      const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
      const nx = -(to.y - from.y), ny = to.x - from.x, len = Math.hypot(nx, ny);
      const bend = 14 * sx * sy;
      const ctrl = { x: mx + nx / len * bend, y: my + ny / len * bend };
      const seen = new Set<string>(), cells: { x: number; y: number; t: number; thorn?: { x: number; y: number } }[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, u = 1 - t;
        const x = snap(u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x) - 1;
        const y = snap(u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y) - 1;
        if (seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        const thorn = i === 18 || i === 38 ? { x: x + (i === 18 ? 1 : -1) * snap(nx / len * 4), y: y + (i === 18 ? 1 : -1) * snap(ny / len * 4) } : undefined;
        cells.push({ x, y, t, thorn });
      }
      return cells;
    });
  })();
  const motes = [{ x: -30, y: 14, d: 0 }, { x: 29, y: 6, d: .7 }, { x: -18, y: 30, d: 1.3 }, { x: 16, y: 32, d: .35 }, { x: 34, y: 24, d: 1 }];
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
      <g clip-path="url(#terrain-cut)">
        <use href="#hex-shape" fill="var(--px-hex-shroud)" opacity=".32" />
        <use href="#hex-shape" fill="none" stroke="var(--px-hex-shroud)" stroke-width="30" opacity=".38" />
        <use href="#hex-shape" fill="none" stroke="var(--px-hex-shroud)" stroke-width="12" opacity=".4" />
      </g>
      <use class="curse-edge" href="#hex-shape" fill="none" stroke="var(--px-arcane)" stroke-width="2" opacity=".75" transform="scale(.9)" />
      {#each tendrils as cells, v (v)}
        {#each cells as c (`o${c.x},${c.y}`)}<rect x={c.x - 1} y={c.y - 1} width="4" height="4" fill="var(--px-hex-shroud)" />{/each}
        {#each cells as c (`c${c.x},${c.y}`)}
          <rect x={c.x} y={c.y} width="2" height="2" fill={c.t < .35 ? '#6b3f91' : c.t < .75 ? 'var(--px-arcane)' : 'var(--px-arcane-glow)'} />
          {#if c.thorn}<rect x={c.thorn.x} y={c.thorn.y} width="2" height="2" fill="var(--px-arcane)" />{/if}
        {/each}
      {/each}
      <g class="ring">
        {#each ring as c (`r${c.x},${c.y}`)}<rect x={c.x - 1} y={c.y - 1} width="4" height="4" fill="var(--px-hex-shroud)" />{/each}
        {#each ring as c (`g${c.x},${c.y}`)}<rect x={c.x} y={c.y} width="2" height="2" fill="var(--px-arcane)" />{/each}
      </g>
      {#each runes as r, i (i)}
        <g class="rune" transform={`translate(${r.x} ${r.y})`} style:animation-delay={`${r.d}s`}>
          <path d="M-3 -5h6v2h2v6h-2v2h-6v-2h-2v-6h2Z" fill="var(--px-hex-shroud)" />
          <path d="M-1 -3h2v2h2v2h-2v2h-2v-2h-2v-2h2Z" fill="var(--px-arcane-glow)" />
        </g>
      {/each}
    </g>
  {/if}
  {/if}
  {#if hex.token !== null}
    <g class:hot={hex.token === 6 || hex.token === 8} class:blocked class="number-token" transform="translate(0 3)" shape-rendering="crispEdges">
      {#if blocked}
        <path class="aura" d="M-12 -21H12v4h5v6h4v18h-4v6h-5v4h-24v-4h-5v-6h-4v-18h4v-6h5Z" fill="var(--px-arcane)" opacity=".7" />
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
  @keyframes aura-pulse { 50% { opacity: .5; } }
  .curse-edge, .ring { animation: aura-pulse 2.4s steps(2, end) infinite; }
  .rune { animation: rune-blink 1.5s steps(1, end) infinite; }
  @keyframes rune-blink { 50% { opacity: .35; } }
  .mote { animation: mote-rise 2s steps(5, end) infinite; }
  @keyframes mote-rise { from { opacity: 0; } 30% { opacity: 1; } to { opacity: 0; transform: translateY(-14px); } }
</style>
