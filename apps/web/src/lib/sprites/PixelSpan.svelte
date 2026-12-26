<script lang="ts">
  import { spanArt, type Joins, type Point, type SpanKind } from './pieces';

  let { a, b, kind, placing = false, patterned = false, pattern = '', joins }: {
    a: Point; b: Point; kind: SpanKind; placing?: boolean; patterned?: boolean; pattern?: string; joins?: Joins;
  } = $props();
  const ax = $derived(a.x);
  const ay = $derived(a.y);
  const bx = $derived(b.x);
  const by = $derived(b.y);
  const art = $derived(spanArt({ x: ax, y: ay }, { x: bx, y: by }, kind, joins));
</script>

<g aria-hidden="true" pointer-events="none">
  <g class:laying={placing} style:--reveal={art.from}>
    <g transform={`translate(${art.x} ${art.y}) scale(${art.pixel})`} shape-rendering="crispEdges">
      {#each art.paths as path (path.fill)}
        <path fill={path.fill} d={path.d} />
      {/each}
    </g>
    {#if patterned}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--px-ink)" stroke-width="2" stroke-dasharray={pattern} />
    {/if}
  </g>
</g>

<style>
  .laying { transform-box: fill-box; animation: lay 380ms steps(8, end) both; }
  @keyframes lay { from { clip-path: inset(var(--reveal)) fill-box; } to { clip-path: inset(0) fill-box; } }
  :global([data-motion='reduced']) .laying { animation: none; }
  @media (prefers-reduced-motion: reduce) { .laying { animation: none; } }
</style>
