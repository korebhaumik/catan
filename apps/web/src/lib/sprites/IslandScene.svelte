<script lang="ts">
  import { DEFAULT_LANDSCAPE, landscapes, SCENE_HEIGHT, SCENE_MOTION_VIEWBOX, SCENE_WIDTH, sceneMarks, type Landscape } from './landscape';
  import { getSettings } from '$lib/ui/settings.svelte';

  let { scene, paused = false }: { scene: Landscape; paused?: boolean } = $props();
  const id = $props.id();
  const settings = getSettings();
  let useFallback = $state(false);
  let unavailable = $state(false);
  let loadedScene = $state<Landscape | null>(null);
  const visibleScene = $derived(useFallback ? DEFAULT_LANDSCAPE : scene);

  function onImageError() {
    if (visibleScene === DEFAULT_LANDSCAPE) unavailable = true;
    else useFallback = true;
  }
</script>

<div class="scene" class:evening={settings.evening} class:paused aria-hidden="true">
  {#if !unavailable}
    {#key visibleScene}
      {@const art = landscapes[visibleScene]}
      <div class="scene-artboard" style:--focus={art.focus} style:--ratio={SCENE_WIDTH / SCENE_HEIGHT}>
        <img src={art.sprite} width={SCENE_WIDTH} height={SCENE_HEIGHT} alt="" draggable="false"
          onload={() => loadedScene = visibleScene} onerror={onImageError} />
        {#if loadedScene === visibleScene}
          <svg class="scene-motion" viewBox={SCENE_MOTION_VIEWBOX}>
            {#if visibleScene === DEFAULT_LANDSCAPE}
              <defs>
                <clipPath id={`${id}-water`}>
                  <path d="M3 65H112V75L99 85 78 96 49 105 54 113 83 123 131 136V140H3ZM174 126H253V140H174Z" />
                </clipPath>
                <pattern id={`${id}-ripples`} width="88" height="82" patternUnits="userSpaceOnUse">
                  <path fill="#7fc5c5" d="M6 67h12v1h-4v1H6zM29 75h18v1h-7v1H29zM48 70h14v1H48zM64 80h16v1H64z" />
                  <path fill="#8ed9d3" d="M7 13h21v1H15v1H7zM33 31h20v1h-6v1H33zM56 19h22v1h-6v1H56zM70 43h16v1H70zM22 56h15v1H22z" />
                  <path fill="#0d404b" d="M1 25h24v1h-8v1H1zM37 38h28v1H37zM55 58h24v1h-6v1H55zM6 50h14v1H6z" />
                </pattern>
              </defs>
              <g clip-path={`url(#${id}-water)`}>
                <rect class="ocean-current" width="344" height="143" fill={`url(#${id}-ripples)`} />
              </g>
            {:else if visibleScene === 'golden-fields'}
              <defs>
                <clipPath id={`${id}-west-wheat`}>
                  <path d="M3 93L26 92 46 88 61 81 90 81 114 84 136 88 122 93 97 96 76 100 54 106 31 113 3 118Z" />
                </clipPath>
                <clipPath id={`${id}-east-wheat`}>
                  <path d="M179 90L192 86 208 84 227 87 247 92 253 94V101L231 104 216 101 204 98 191 94Z" />
                </clipPath>
              </defs>
              {#each ['west', 'east'] as field (field)}
                <g clip-path={`url(#${id}-${field}-wheat)`}>
                  <image class="wheat-sway" class:east={field === 'east'} href={art.sprite} width="256" height="143" />
                  <path class="wheat-ripple" d="M-36 77h18l-13 43h-18Z" fill="#ffe89f" />
                </g>
              {/each}
            {/if}
            {#each art.particles as [mark, x, y, delay] (`${x},${y}`)}
              <g transform={`translate(${x} ${y})`}>
                <path class={['particle', mark]} d={sceneMarks[mark].path} fill={sceneMarks[mark].fill}
                  style:animation-delay={`${delay}s`} />
              </g>
            {/each}
          </svg>
        {/if}
      </div>
    {/key}
  {/if}
</div>

<style>
  .scene { position: absolute; inset: 0; container-type: size; overflow: hidden; pointer-events: none; }
  .scene-artboard {
    /* Crop the sprite and its motion layer together, using the scene's focal point. */
    --art-width: max(100cqw, calc(100cqh * var(--ratio)));
    position: absolute;
    width: var(--art-width);
    aspect-ratio: var(--ratio);
    left: calc((100cqw - var(--art-width)) * var(--focus));
    top: calc((100cqh - var(--art-width) / var(--ratio)) / 2);
  }
  img, .scene-motion { position: absolute; inset: 0; width: 100%; height: 100%; }
  img { image-rendering: pixelated; }
  .scene-motion { shape-rendering: crispEdges; }
  .scene.paused .scene-motion * { animation-play-state: paused; }
  .ocean-current { opacity: 0; animation: current 7.2s steps(88, end) infinite; }
  .wheat-sway { opacity: 0; image-rendering: pixelated; animation: sway 3s steps(3, end) infinite alternate; }
  .wheat-sway.east { animation-delay: -1.4s; }
  .wheat-ripple { opacity: 0; animation: field-ripple 5.8s steps(65, end) -1.5s infinite; }
  .evening { filter: sepia(.3) hue-rotate(330deg) brightness(.75); }
  .particle { opacity: 0; }
  .water { animation: glint 5s steps(5, end) infinite; }
  .chimney { animation: wisp 4.4s steps(6, end) infinite; }
  .smoke { animation: puff 7s steps(7, end) infinite; }
  .snow { animation: flurry 8s steps(8, end) infinite; }
  .wind { animation: gust 6s steps(6, end) infinite; }
  @keyframes glint {
    25% { opacity: .64; }
    60% { opacity: .3; }
    100% { transform: translateX(5px); }
  }
  @keyframes current {
    from { opacity: .55; transform: translateX(0); }
    to { opacity: .55; transform: translateX(-88px); }
  }
  @keyframes sway {
    from { opacity: .8; transform: translateX(-1px); }
    to { opacity: .8; transform: translateX(1px); }
  }
  @keyframes field-ripple {
    12%, 88% { opacity: .21; }
    100% { transform: translateX(320px); }
  }
  @keyframes wisp {
    25%, 45% { opacity: .52; }
    100% { transform: translate(5px, -7px); }
  }
  @keyframes puff {
    25% { opacity: .48; }
    100% { transform: translate(9px, -12px); }
  }
  @keyframes flurry {
    30%, 70% { opacity: .67; }
    100% { transform: translate(5px, 12px); }
  }
  @keyframes gust {
    30% { opacity: .56; }
    100% { transform: translate(10px, -2px); }
  }
</style>
