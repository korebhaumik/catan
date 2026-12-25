<script lang="ts">
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import type { SpriteName } from '$lib/sprites/art';
  import { DICE_SETTLE_MS } from './flights';

  export interface Toss { seq: number; dice: [number, number]; from: { x: number; y: number }; to: { x: number; y: number }; settled: boolean }
  let { toss }: { toss: Toss } = $props();

  const total = $derived(toss.dice[0] + toss.dice[1]);
  // Faces shown while a die is in the air. The last one gives way to the real result.
  const tumble = [[3, 5, 1, 6, 2, 4, 3, 5], [6, 2, 4, 1, 5, 3, 6, 2]];
  const face = (value: number) => `dice${value}` as SpriteName;
</script>

<div class="toss" class:settled={toss.settled}
  style={`--x:${toss.to.x}px;--y:${toss.to.y}px;--sx:${toss.from.x - toss.to.x}px;--sy:${toss.from.y - toss.to.y}px;--time:${DICE_SETTLE_MS}ms`}>
  {#each toss.dice as value, die (die)}
    <span class="throw" class:second={die === 1}>
      <span class="shadow"></span>
      <span class="bounce"><span class="spin">
        {#if toss.settled}<PixelSprite name={face(value)} scale={4} />
        {:else}{#each tumble[die]! as frame, i (i)}<span class="frame" style:--frame={i}><PixelSprite name={face(frame)} scale={4} /></span>{/each}{/if}
      </span></span>
    </span>
  {/each}
  {#if toss.settled}
    <span class="total" class:hot={total === 6 || total === 8} class:seven={total === 7}><PixelWord text={String(total)} /></span>
  {/if}
</div>

<style>
  .toss { position: absolute; left: var(--x); top: var(--y); width: 0; height: 0; }
  .toss.settled { animation: put-away 1.1s steps(22, end) both; }
  @keyframes put-away { 0%, 78% { opacity: 1; translate: 0 0; } 100% { opacity: 0; translate: 0 -26px; } }
  .throw { position: absolute; left: -78px; top: -32px; width: 64px; height: 64px; animation: throw var(--time) cubic-bezier(.2, .7, .35, 1) both; }
  .throw.second { left: 14px; animation-duration: calc(var(--time) * .92); }
  .settled :is(.throw, .bounce, .spin, .shadow) { animation: none; }
  @keyframes throw { from { transform: translate(var(--sx), var(--sy)); } }
  .bounce { display: block; animation: bounce var(--time) both; }
  @keyframes bounce {
    0% { transform: translateY(0); animation-timing-function: ease-out; }
    26% { transform: translateY(-120px); animation-timing-function: ease-in; }
    54% { transform: translateY(0); animation-timing-function: ease-out; }
    70% { transform: translateY(-38px); animation-timing-function: ease-in; }
    84% { transform: translateY(0); animation-timing-function: ease-out; }
    92% { transform: translateY(-9px); }
    100% { transform: translateY(0); }
  }
  .spin { position: relative; display: block; width: 64px; height: 64px; rotate: -8deg; animation: spin var(--time) steps(12, end) both; }
  .second .spin { rotate: 7deg; animation-direction: normal; animation-name: spin-back; }
  @keyframes spin { from { rotate: -548deg; } }
  @keyframes spin-back { from { rotate: 487deg; } }
  .frame { position: absolute; inset: 0; opacity: 0; animation: show calc(var(--time) / 8) calc(var(--frame) * var(--time) / 8) steps(1, end); }
  .frame:last-child { animation-fill-mode: forwards; }
  @keyframes show { from, to { opacity: 1; } }
  .shadow { position: absolute; left: 4px; right: 4px; bottom: -8px; height: 12px; background: #07121788; }
  .total {
    position: absolute; left: 0; top: 46px; display: grid; place-items: center; min-width: 74px; padding: 9px 14px 10px; translate: -50% 0;
    color: var(--px-ink); background: var(--px-ivory); border: 3px solid var(--px-ink); box-shadow: inset 0 -4px 0 var(--px-paper), 0 6px 0 #07121799;
    animation: total-in 260ms steps(5, end) both;
  }
  .total :global(.pixel-word) { height: 30px; }
  .total.hot { color: var(--px-red); }
  .total.seven { color: var(--px-ivory); background: var(--px-violet); box-shadow: inset 0 -4px 0 var(--px-hex-shroud), 0 6px 0 #07121799; }
  @keyframes total-in { from { scale: .2; opacity: 0; } 60% { scale: 1.25; opacity: 1; } }
</style>
