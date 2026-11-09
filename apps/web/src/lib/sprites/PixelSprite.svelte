<script lang="ts">
  import { sprites, type SpriteName } from './art';

  let { name, scale = 2, size, label, x, y, class: className = '' }: {
    name: SpriteName;
    scale?: number;
    size?: number;
    label?: string;
    x?: number;
    y?: number;
    class?: string;
  } = $props();
  const sprite = $derived(sprites[name]);
  const width = $derived(size ?? sprite.width * scale);
  const height = $derived(size ?? sprite.height * scale);
</script>

<svg class={`pixel-sprite ${className}`} {x} {y} {width} {height}
  viewBox={`0 0 ${sprite.width} ${sprite.height}`} shape-rendering="crispEdges"
  role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label || undefined}>
  {#each sprite.paths as path (path.fill)}
    <path fill={path.fill} d={path.d} />
  {/each}
</svg>
