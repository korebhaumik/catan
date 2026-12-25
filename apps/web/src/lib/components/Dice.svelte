<script lang="ts">
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { DICE_SETTLE_MS } from '$lib/effects/flights';
  import type { SpriteName } from '$lib/sprites/art';

  let { dice, rolling, rollKey }: { dice: [number, number] | null; rolling: boolean; rollKey: number } = $props();
  const tumble = [[3, 5], [1, 2], [6, 4], [4, 3], [2, 6], [5, 1], [3, 4], [6, 2]];
  const face = (value: number) => `dice${value}` as SpriteName;
</script>

<div class="dice" class:rolling class:unrolled={!dice} style:--tick={`${DICE_SETTLE_MS / tumble.length}ms`} role="img" aria-label={dice ? `Dice ${dice[0]} and ${dice[1]}` : 'Dice ready'}>
  {#if rolling}
    {#each tumble as [left, right], i (i)}
      <span class="frame" style:--frame={i} aria-hidden="true">
        <PixelSprite name={face(left)} scale={1.5} />
        <PixelSprite name={face(right)} scale={1.5} />
      </span>
    {/each}
  {/if}
  {#key rollKey}
    <span class="settled">
      <PixelSprite name={face(dice?.[0] ?? 3)} scale={1.5} />
      <PixelSprite name={face(dice?.[1] ?? 5)} scale={1.5} />
    </span>
  {/key}
</div>

<style>
  .dice { position: relative; width: 55px; height: 24px; flex: none; }
  .unrolled { opacity: .58; }
  .frame, .settled { position: absolute; display: flex; gap: 5px; }
  .rolling .settled { visibility: hidden; }
  .frame { opacity: 0; animation: tumble var(--tick) steps(1, end) both; animation-delay: calc(var(--frame) * var(--tick)); }
  .frame:nth-child(odd) { translate: 0 -3px; rotate: -9deg; }
  .frame:nth-child(even) { translate: 0 2px; rotate: 8deg; }
  .settled { animation: pixel-shake .18s steps(4, end); }
  @keyframes tumble { 0% { opacity: 1; } 100% { opacity: 0; } }
  :global([data-motion='reduced']) .rolling .settled { visibility: visible; }
  @media (prefers-reduced-motion: reduce) { .rolling .settled { visibility: visible; } }
</style>
