<script lang="ts">
  import type { Hex } from '@catan/game-engine';
  import { onMount } from 'svelte';
  import { SCENE_SHIFT, SEA_DROP } from './projection';
  import { createSea, type SeaView } from './sea';

  let { hexes, viewBox, width, evening, still, onFallback }: {
    hexes: readonly Hex[];
    viewBox: string;
    /** Layout width of the map, which the view box fills exactly. */
    width: number;
    evening: boolean;
    /** Hold the water still for people who prefer less motion. */
    still: boolean;
    onFallback: () => void;
  } = $props();

  /** Enough for a lively sea while leaving phones mostly idle. */
  const FRAME_MS = 100;
  let canvas: HTMLCanvasElement;
  let sea = $state.raw<ReturnType<typeof createSea>>(null);
  let place = $state.raw<SeaView>();
  let seconds = 40;

  const view = $derived.by((): SeaView => {
    const [left = 0, top = 0, w = 1, h = 1] = viewBox.split(' ').map(Number);
    return { left, top: top - SEA_DROP - SCENE_SHIFT, width: w, height: h };
  });
  const scale = $derived(width / view.width);

  function paint() {
    if (sea && width) place = sea.draw(view, seconds, evening);
  }

  onMount(() => {
    sea = createSea(canvas, hexes);
    if (!sea) onFallback();
    const lost = () => { sea = null; onFallback(); };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      sea?.destroy();
      sea = null;
    };
  });

  // Follow the map at once when it moves or the light changes.
  $effect(paint);

  $effect(() => {
    if (!sea || still) return;
    // Sleep between frames. Asking for every display frame would restyle the whole page 60 times a second.
    let frame = 0, timer: ReturnType<typeof setTimeout>, last = performance.now();
    const tick = (now: number) => {
      seconds += Math.min(.25, (now - last) / 1000);
      last = now;
      paint();
      timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, FRAME_MS);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"
  style={place ? `width:${place.width * scale}px;height:${place.height * scale}px;transform:translate(${(place.left - view.left) * scale}px,${(place.top - view.top) * scale}px)` : ''}></canvas>

<style>
  canvas { position: absolute; top: 0; left: 0; image-rendering: pixelated; transform-origin: 0 0; pointer-events: none; animation: surface 500ms both; }
  @keyframes surface { from { opacity: 0; } }
  :global([data-motion='reduced']) canvas { animation: none; }
  @media (prefers-reduced-motion: reduce) { canvas { animation: none; } }
</style>
