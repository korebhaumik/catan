<script lang="ts">
  import type { PlayerColor } from '@catan/game-engine';
  import PixelSprite from './PixelSprite.svelte';
  import { pieceMarks, pieceStyle } from './pieces';

  let { kind, color, patterned = false, placing = false, ghost = false }: {
    kind: 'city' | 'settlement'; color: PlayerColor; patterned?: boolean; placing?: boolean; ghost?: boolean;
  } = $props();
  const city = $derived(kind === 'city');
</script>

<g style={pieceStyle(color)} aria-hidden="true" pointer-events="none">
  <g class:placing class:city>
    <PixelSprite name={kind} scale={1.85} x={city ? -22 : -15} y={city ? -34 : -24} />
    {#if patterned}<path d={pieceMarks[color]} fill="var(--px-ink)" transform={city ? 'translate(10 -29) scale(.7)' : 'translate(-1 -12)'} />{/if}
    {#if !ghost}
      <path class="smoke" d="M0 1h2V0h3v2h2v3H1V4H0Z" fill="var(--px-foam)" transform={city ? 'translate(-12 -25)' : 'translate(4 -27)'} />
      <rect class="window" x={city ? 3 : -8} y={city ? -11 : -4} width="2" height="2" fill="var(--px-gold)" />
      {#if city}
        <path class="flag-tip" d="M14 -32h5v2h-1v2h-4Z" fill="var(--px-piece-light)" />
      {/if}
    {/if}
  </g>
  {#if placing && city}
    <g class="sparkles"><PixelSprite name="sparkle" scale={1.6} x={7} y={-40} /></g>
    <g class="sparkles late"><PixelSprite name="sparkle" scale={1.3} x={-28} y={-26} /></g>
  {/if}
</g>

<style>
  .placing { animation: drop 460ms steps(4, end) both; }
  .placing.city { animation: upgrade 520ms steps(9, end) both; }
  .smoke { animation: chimney 1.6s steps(4, end) infinite; }
  .window, .flag-tip { animation: flicker 2.4s steps(2, end) infinite; }
  .sparkles { animation: chimney .6s 380ms steps(4, end) both; }
  .sparkles.late { animation-delay: 560ms; }
  @keyframes drop { from { translate: 0 -64px; opacity: 0; } 48% { translate: 0 0; opacity: 1; } 70% { translate: 0 -10px; } to { translate: 0 0; } }
  @keyframes upgrade { from { clip-path: inset(100% 0 0) fill-box; } to { clip-path: inset(0) fill-box; } }
  @keyframes chimney { from { opacity: .65; } to { translate: 3px -8px; opacity: 0; } }
  @keyframes flicker { 70%, 100% { opacity: .25; } }
  :global([data-motion='reduced']) :is(.placing, .smoke, .window, .flag-tip, .sparkles) { animation: none; }
  :global([data-motion='reduced']) :is(.smoke, .sparkles) { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .placing, .window, .flag-tip { animation: none; }
    .smoke, .sparkles { display: none; }
  }
</style>
