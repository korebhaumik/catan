<script lang="ts">
  import { developmentArt, hasDevelopmentArt, hasResourceCardArt, isPortraitSprite, portraitImages, portraitSprite, resourceCardArt, resourceSilhouettes, sprites, type SpriteName } from './art';

  let { name, scale = 2, size, label, x, y, variant = 'icon', class: className = '' }: {
    name: SpriteName;
    scale?: number;
    size?: number;
    label?: string;
    x?: number;
    y?: number;
    variant?: 'icon' | 'card' | 'silhouette';
    class?: string;
  } = $props();
  const development = $derived(hasDevelopmentArt(name) ? developmentArt[name] : undefined);
  const card = $derived(variant === 'card' ? development?.card ?? (hasResourceCardArt(name) ? resourceCardArt[name] : undefined) : undefined);
  const resourceSilhouette = $derived(name === 'wood' || name === 'sheep' ? resourceSilhouettes[name] : undefined);
  const silhouette = $derived(variant === 'silhouette' ? development?.card ?? resourceSilhouette : undefined);
  const sprite = $derived(card ?? silhouette ?? (isPortraitSprite(name) ? portraitSprite : sprites[name]));
  const referenceImage = $derived(isPortraitSprite(name) ? portraitImages[name] : variant !== 'icon'
    ? development?.image ?? (name === 'sheep' ? resourceCardArt.sheep.image : undefined)
    : undefined);
  const width = $derived(size ?? sprite.width * scale);
  const height = $derived(size ?? sprite.height * scale);
</script>

<svg class={`pixel-sprite ${className}`} {x} {y} {width} {height}
  viewBox={`0 0 ${sprite.width} ${sprite.height}`} shape-rendering="crispEdges"
  role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label || undefined}>
  <g class:idle-rest={card?.replaceDuringIdle}>
    {#if referenceImage}
      <image href={referenceImage} width={sprite.width} height={sprite.height}
        class="reference-art" class:reference-silhouette={variant === 'silhouette'} />
    {:else}
      {#each sprite.paths as path (path.fill)}
        <path fill={path.fill} d={path.d} />
      {/each}
    {/if}
  </g>
  {#if card}
    {#each card.idle as frame, index}
      <g class="idle-frame" class:idle-second={index === 1}>
        {#each frame.paths as path (path.fill)}
          <path fill={path.fill} d={path.d} />
        {/each}
      </g>
    {/each}
  {/if}
</svg>

<style>
  .reference-art { image-rendering: pixelated; }
  .reference-silhouette { filter: brightness(0); }
  .idle-rest { animation: sprite-rest 7s steps(1, end) infinite; }
  .idle-frame { opacity: 0; animation: sprite-idle 7s steps(1, end) infinite; }
  .idle-second { animation-name: sprite-idle-second; }
  @keyframes sprite-rest { 0%, 94%, 100% { opacity: 1; } 82% { opacity: 0; } }
  @keyframes sprite-idle { 0%, 88%, 100% { opacity: 0; } 82% { opacity: 1; } }
  @keyframes sprite-idle-second { 0%, 94%, 100% { opacity: 0; } 88% { opacity: 1; } }
  :global([data-motion='reduced']) :is(.idle-rest, .idle-frame) { animation: none; }
  @media (prefers-reduced-motion: reduce) {
    .idle-rest, .idle-frame { animation: none; }
  }
</style>
