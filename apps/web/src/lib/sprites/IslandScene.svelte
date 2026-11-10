<script lang="ts">
  import { driftingCloud, landscapes, type Landscape } from './landscape';
  import { getSettings } from '$lib/ui/settings.svelte';

  let { scene }: { scene: Landscape } = $props();
  const landscape = $derived(landscapes[scene]?.art ?? landscapes.archipelago.art);
  const settings = getSettings();
  const cloud = driftingCloud;
  const wakes = Array.from({ length: 35 }, (_, i) => ({
    x: i * 59 % 320, y: 118 + i * 29 % 76, w: 2 + i * 17 % 13,
  }));
</script>

<svg class="scene" class:evening={settings.evening} viewBox="0 0 320 194" preserveAspectRatio="xMidYMid slice"
  shape-rendering="crispEdges" aria-hidden="true">
  {#each landscape.paths as path (path.fill)}<path fill={path.fill} d={path.d} />{/each}
  <g class="clouds">
    {#each [[17, 42, .8], [104, 54, .58], [263, 30, .65]] as [x, y, size] (x)}
      <g transform={`translate(${x}, ${y}) scale(${size})`} opacity=".66">
        {#each cloud.paths as path (path.fill)}<path fill={path.fill} d={path.d} />{/each}
      </g>
    {/each}
  </g>
  <g class="wakes">
    {#each wakes as wake, i (i)}
      {#if wake.x < 105 || wake.y > 161}
        <rect x={wake.x} y={wake.y} width={wake.w} height="1" fill="var(--px-foam)" opacity=".66" />
      {/if}
    {/each}
  </g>
</svg>

<style>
  .scene { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; }
  .evening { filter: sepia(.3) hue-rotate(330deg) brightness(.75); }
  .clouds { animation: sail 24s steps(18, end) infinite alternate; }
  .wakes { animation: glint 3s steps(4, end) infinite alternate; }
  @keyframes sail { to { transform: translateX(24px); } }
  @keyframes glint { from { opacity: .3; } to { opacity: .85; transform: translateX(6px); } }
</style>
