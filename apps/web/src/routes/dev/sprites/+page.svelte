<script lang="ts">
  import type { PlayerColor } from '@catan/game-engine';
  import ResourceCard from '$lib/components/ResourceCard.svelte';
  import DevelopmentArt from '$lib/components/DevelopmentArt.svelte';
  import BuildingSprite from '$lib/sprites/BuildingSprite.svelte';
  import HarborSprite from '$lib/sprites/HarborSprite.svelte';
  import PixelSpan from '$lib/sprites/PixelSpan.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle, roadPatterns } from '$lib/sprites/pieces';
  import { devCards, developmentTypes, resourceLabels } from '$lib/ui/presentation';
  import type { SpriteName } from '$lib/sprites/art';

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
  const resources = ['wood', 'brick', 'sheep'] as const;
  const scales = [1, 2, 3];
</script>

{#snippet artSamples(name: SpriteName, label: string)}
  {#each ['light', 'dark'] as background}
    <div class="resource-samples">
      {#each scales as scale}
        <figure class="resource-figure {background}">
          <div class="sprite-pair">
            <PixelSprite {name} variant="card" {scale} label={`${label} card art`} />
            <PixelSprite {name} {scale} label={`${label} icon`} />
          </div>
          <figcaption>{scale}× · {background} · art + icon</figcaption>
        </figure>
      {/each}
    </div>
  {/each}
{/snippet}

<main>
  <h1>Board sprite gallery</h1>
  <label><input type="checkbox" bind:checked={patterned} /> Colorblind patterns</label>
  <button class="btn" onclick={() => motionKey++}>Replay placements</button>

  <section class="resource-gallery" aria-labelledby="development-art">
    <h2 id="development-art">Development card art</h2>
    <div class="development-preview" data-palette={patterned ? 'patterns' : undefined}>
      {#each developmentTypes as type (type)}
        <figure class="panel parchment dev-sample">
          <DevelopmentArt {type} />
          <figcaption>{devCards[type].name}</figcaption>
        </figure>
      {/each}
    </div>
    {#each developmentTypes as type (type)}
      {@const { name, art } = devCards[type]}
      <h3>{name}</h3>
      <div class="silhouette-preview light">
        <span>Silhouette</span>
        <PixelSprite name={art} variant="silhouette" scale={1} label={`${name} silhouette at 1×`} />
        <PixelSprite name={art} variant="silhouette" scale={3} label={`${name} silhouette at 3×`} />
      </div>
      {@render artSamples(art, name)}
    {/each}
  </section>

  <section class="resource-gallery" aria-labelledby="resource-art">
    <h2 id="resource-art">Resource art</h2>
    <div class="card-preview" data-palette={patterned ? 'patterns' : undefined}>
      {#each resources as resource (resource)}
        <ResourceCard {resource} count={3} />
      {/each}
    </div>
    {#each resources as resource (resource)}
      <h3>{resourceLabels[resource]}</h3>
      {#if resource !== 'brick'}
        <div class="silhouette-preview light">
          <span>Silhouette</span>
          <PixelSprite name={resource} variant="silhouette" scale={1} label={`${resourceLabels[resource]} silhouette at 1×`} />
          <PixelSprite name={resource} variant="silhouette" scale={3} label={`${resourceLabels[resource]} silhouette at 3×`} />
        </div>
      {/if}
      {@render artSamples(resource, resourceLabels[resource])}
    {/each}
  </section>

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
  .samples svg { display: block; width: 100%; background: var(--px-ocean); }
  figcaption { padding: 6px; }
  .resource-gallery { margin-block: 20px 28px; }
  .resource-gallery h3 { margin: 14px 0 6px; }
  .card-preview { display: flex; flex-wrap: wrap; gap: 12px; padding-block: 4px 8px; }
  .development-preview { display: flex; flex-wrap: wrap; gap: 10px; width: fit-content; }
  .development-preview .dev-sample { width: 146px; padding: 7px; text-align: center; background: var(--px-paper); }
  .resource-samples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 6px; }
  .resource-figure { display: flex; flex-direction: column; justify-content: end; }
  .sprite-pair, .silhouette-preview { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px; }
  .silhouette-preview { width: fit-content; margin-bottom: 6px; }
  .light { background: var(--px-paper); color: var(--px-ink); }
  .dark { background: var(--px-deep); color: var(--px-ivory); }
  @media (max-width: 640px) {
    .resource-samples { grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr)); }
  }
</style>
