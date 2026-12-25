<script lang="ts">
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { resourceFaces } from '$lib/sprites/resourceFaces';
  import { FLIGHT_MS } from './flights';
  import type { LiveFlight } from './flightDeck.svelte';

  let { flights }: { flights: LiveFlight[] } = $props();
  const lift = ({ start, end }: LiveFlight) => -Math.min(150, 46 + Math.hypot(end.x - start.x, end.y - start.y) * .16);
</script>

<!-- Cross-screen travel is smooth so a card is easy to follow; everything drawn on the card stays pixel-crisp. -->
{#each flights as flight (flight.id)}
  <span class="flight" style={`--x0:${flight.start.x}px;--y0:${flight.start.y}px;--x1:${flight.end.x}px;--y1:${flight.end.y}px;--lift:${lift(flight)}px;--delay:${flight.delay}ms;--time:${FLIGHT_MS}ms`}>
    <span class="arc">
      <span class="flying-card" class:hidden-face={flight.face === 'back' || flight.face === 'devBack'}>
        {#if flight.face === 'back' || flight.face === 'devBack'}<PixelSprite name={flight.face} scale={2} />
        {:else}<img src={resourceFaces[flight.face]} alt="" draggable="false" />{/if}
      </span>
    </span>
  </span>
{/each}

<style>
  .flight { position: absolute; top: 0; left: 0; width: 0; height: 0; opacity: 0; will-change: transform; animation: travel var(--time) var(--delay) cubic-bezier(.45, .05, .55, .95) both; }
  @keyframes travel {
    from { transform: translate(var(--x0), var(--y0)); opacity: 1; }
    to { transform: translate(var(--x1), var(--y1)); opacity: 1; }
  }
  .arc { display: block; animation: arc var(--time) var(--delay) both; }
  @keyframes arc {
    0% { transform: translateY(0); animation-timing-function: cubic-bezier(.2, .7, .4, 1); }
    45% { transform: translateY(var(--lift)); animation-timing-function: cubic-bezier(.6, 0, .8, .4); }
    100% { transform: translateY(0); }
  }
  .flying-card {
    position: absolute; left: -20px; top: -26px; display: grid; place-items: center; width: 40px; height: 52px; padding: 3px;
    background: var(--px-paper); border: 2px solid var(--px-ink); box-shadow: inset 2px 2px var(--px-ivory), 3px 5px 0 #07121766;
    animation: handle var(--time) var(--delay) both;
  }
  @keyframes handle { 0% { transform: scale(.35) rotate(-24deg); } 35% { transform: scale(1.12) rotate(8deg); } 100% { transform: scale(.82) rotate(0); } }
  .flying-card img { width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; }
  .hidden-face { background: var(--panel-3); box-shadow: inset 0 0 0 2px var(--px-tan), 3px 5px 0 #07121766; }
</style>
