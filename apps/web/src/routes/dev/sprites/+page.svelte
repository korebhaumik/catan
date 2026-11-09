<script lang="ts">
  import type { PlayerColor } from '@catan/game-engine';
  import BuildingSprite from '$lib/sprites/BuildingSprite.svelte';
  import HarborSprite from '$lib/sprites/HarborSprite.svelte';
  import PixelSpan from '$lib/sprites/PixelSpan.svelte';
  import { pieceStyle, roadPatterns } from '$lib/sprites/pieces';

  const colors: PlayerColor[] = ['red', 'blue', 'white', 'orange', 'green', 'brown'];
  const orientations = Array.from({ length: 6 }, (_, i) => (30 + i * 60) * Math.PI / 180);
  const harborVertices: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 35, y: 100 }, { x: 135, y: 100 }];
  const states: { name: string; claim?: { side: 0 | 1; color: PlayerColor; kind: 'settlement' | 'city' } }[] = [
    { name: 'Unclaimed' },
    { name: 'Settlement on the left', claim: { side: 0, color: 'red', kind: 'settlement' } },
    { name: 'Settlement on the right', claim: { side: 1, color: 'blue', kind: 'settlement' } },
    { name: 'City upgrade', claim: { side: 0, color: 'white', kind: 'city' } },
  ];
  let patterned = $state(false);
  let motionKey = $state(0);
</script>

<main>
  <h1>Board sprite gallery</h1>
  <label><input type="checkbox" bind:checked={patterned} /> Player patterns</label>
  <button class="btn" onclick={() => motionKey++}>Replay placements</button>

  {#key motionKey}
    <h2>Roads, settlements and cities</h2>
    <div class="samples">
      {#each colors as color}
        <figure>
          <svg viewBox="0 0 170 125" role="img" aria-label={`${color} road orientations, cottage and city`} style={pieceStyle(color)}>
            {#each orientations as angle}
              <PixelSpan a={{ x: 45 + 12 * Math.cos(angle), y: 47 + 12 * Math.sin(angle) }}
                b={{ x: 45 + 39 * Math.cos(angle), y: 47 + 39 * Math.sin(angle) }} kind="road"
                placing={motionKey > 0} {patterned} pattern={roadPatterns[color]} />
            {/each}
            <g transform="translate(125 48)"><BuildingSprite kind="settlement" {color} {patterned} placing={motionKey > 0} /></g>
            <g transform="translate(125 102)"><BuildingSprite kind="city" {color} {patterned} placing={motionKey > 0} /></g>
          </svg>
          <figcaption>{color}</figcaption>
        </figure>
      {/each}
    </div>

    <h2>Harbor states and orientations</h2>
    <div class="samples">
      {#each states as state}
        <figure>
          <svg viewBox="0 0 170 125" role="group" aria-label={state.name}>
            <HarborSprite dock={{ x: 85, y: 57 }} vertices={harborVertices} ratio={state.claim ? 2 : 3}
              resource={state.claim ? 'wood' : undefined} {patterned}
              claim={state.claim ? { ...state.claim, placing: motionKey > 0 } : undefined} />
            {#if state.claim}
              {@const point = harborVertices[state.claim.side]}
              <g transform={`translate(${point.x} ${point.y})`}>
                <BuildingSprite kind={state.claim.kind} color={state.claim.color} {patterned} placing={motionKey > 0} />
              </g>
            {/if}
          </svg>
          <figcaption>{state.name}</figcaption>
        </figure>
      {/each}
      {#each orientations as angle, i}
        <figure>
          <svg viewBox="0 0 170 125" role="group" aria-label={`Harbor orientation ${i + 1}`}>
            <HarborSprite dock={{ x: 85, y: 62 }} ratio={3} {patterned} vertices={[
              { x: 85 + 42 * Math.cos(angle - .65), y: 62 + 42 * Math.sin(angle - .65) },
              { x: 85 + 42 * Math.cos(angle + .65), y: 62 + 42 * Math.sin(angle + .65) },
            ]} />
          </svg>
          <figcaption>Orientation {i + 1}</figcaption>
        </figure>
      {/each}
    </div>
  {/key}
</main>

<style>
  main { padding: 16px; max-width: 1100px; margin: auto; }
  h1, h2 { margin: 16px 0 8px; }
  label { margin-right: 12px; }
  .samples { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
  figure { margin: 0; background: var(--panel); border: 2px solid var(--line); }
  svg { display: block; width: 100%; background: var(--px-ocean); }
  figcaption { padding: 6px; }
</style>
