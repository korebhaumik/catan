<script lang="ts">
  import type { DevCardType, PlayerColor } from '@catan/game-engine';
  import DevelopmentArt from '$lib/components/DevelopmentArt.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import { devCards } from '$lib/ui/presentation';

  export interface DevNotice { type: DevCardType; bought: boolean; seq: number; name: string; mine: boolean; color: PlayerColor }
  let { notice }: { notice: DevNotice } = $props();
</script>

<div class="reveal" class:drawn={notice.bought} style={pieceStyle(notice.color)}>
  <div class="flip">
    <div class="front parchment"><DevelopmentArt type={notice.type} /><strong>{devCards[notice.type].name}</strong></div>
    <div class="reverse" aria-hidden="true"><PixelSprite name="devBack" scale={5} /></div>
  </div>
  <p>{notice.bought ? 'You drew' : notice.mine ? 'You played' : `${notice.name} played`} <span class="sr-only">{devCards[notice.type].name}</span></p>
</div>

<style>
  .reveal { display: grid; justify-items: center; gap: 8px; perspective: 700px; animation: present 2.8s both; }
  @keyframes present {
    0% { transform: translateY(90px) scale(.5); opacity: 0; animation-timing-function: cubic-bezier(.15, .85, .3, 1); }
    14% { transform: none; opacity: 1; }
    88% { transform: none; opacity: 1; animation-timing-function: steps(5, end); }
    100% { transform: translateY(-24px); opacity: 0; }
  }
  .flip { display: grid; transform-style: preserve-3d; animation: turn-over .62s .12s steps(9, end) both; }
  @keyframes turn-over { from { transform: rotateY(180deg); } }
  .front, .reverse { grid-area: 1 / 1; backface-visibility: hidden; border: 3px solid var(--px-ink); box-shadow: 0 0 0 3px var(--px-piece), 0 9px 0 3px #07121799; }
  .front { width: 118px; padding: 8px 8px 9px; text-align: center; background-color: var(--px-paper); }
  .front strong { display: block; margin-top: 6px; font: 850 13px/1.15 var(--font-body); }
  .reverse { display: grid; place-items: center; background: var(--panel-3); transform: rotateY(180deg); }
  p { margin-top: 4px; padding: 3px 9px; color: var(--px-ivory); background: var(--px-ink); font: 750 var(--small)/1.3 var(--font-body); }
</style>
