<script lang="ts">
  import type { PlayerColor } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import { tableAvatar } from '$lib/ui/presentation';

  // A pennant that sweeps across the table for the two moments nobody should miss.
  let { kind, color }: { kind: 'turn' | 'robber'; color: PlayerColor } = $props();
</script>

<div class="splash" class:robber={kind === 'robber'} style={pieceStyle(color)}>
  <div class="band">
    <div class="copy">
      <span class="medal"><PixelSprite name={kind === 'robber' ? 'robber' : tableAvatar(color)} scale={kind === 'robber' ? 3.4 : 3.6} /></span>
      <PixelWord text={kind === 'robber' ? 'ROBBER' : 'YOUR TURN'} />
    </div>
  </div>
</div>

<style>
  .splash { position: absolute; inset: 0; display: grid; align-items: center; overflow: hidden; }
  .band {
    --face: var(--px-piece-dark);
    height: 104px; display: grid; place-items: center; margin-top: -12vh; color: var(--px-ivory);
    background: repeating-linear-gradient(90deg, #ffffff0f 0 12px, transparent 12px 24px), var(--face);
    border-block: 4px solid var(--px-ink); box-shadow: inset 0 5px 0 var(--px-piece-light), inset 0 -5px 0 var(--px-piece-light), 0 10px 0 #07121766;
    animation: sweep 1500ms both;
  }
  .robber .band { --face: var(--px-hex-shroud); --px-piece-light: var(--px-arcane); }
  @keyframes sweep {
    0% { clip-path: inset(-20px 100% -20px 0); animation-timing-function: steps(9, end); }
    20% { clip-path: inset(-20px 0 -20px 0); }
    80% { clip-path: inset(-20px 0 -20px 0); animation-timing-function: steps(8, end); }
    100% { clip-path: inset(-20px 0 -20px 100%); }
  }
  .copy { display: flex; align-items: center; gap: 22px; animation: settle 1500ms both; }
  @keyframes settle { 0% { transform: translateX(-120px); animation-timing-function: cubic-bezier(.1, .8, .3, 1); } 30% { transform: none; } }
  .copy :global(.pixel-word) { height: clamp(28px, 6vw, 46px); filter: drop-shadow(0 4px var(--px-ink)); }
  .medal { display: grid; place-items: center; min-width: 66px; height: 66px; background: var(--surface-sunk); border: 3px solid var(--px-ink); box-shadow: 0 0 0 3px var(--px-piece-light); }
  .robber .medal { background: var(--px-violet); }
  @media (max-width: 560px) { .band { height: 84px; } .copy { gap: 14px; } .medal { zoom: .8; } }
</style>
