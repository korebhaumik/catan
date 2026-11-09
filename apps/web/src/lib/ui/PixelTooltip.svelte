<script lang="ts">
  import type { Snippet } from 'svelte';

  let { text, children }: { text: string; children: Snippet<[string]> } = $props();
  const id = $props.id();
</script>

<div class="tooltip-anchor">
  {@render children(id)}
  <span role="tooltip" {id}>{text}</span>
</div>

<style>
  .tooltip-anchor { position: relative; display: flex; flex: 1 0 auto; }
  [role='tooltip'] {
    display: none; position: absolute; z-index: var(--z-controls);
    inset-block-end: calc(100% + 5px); left: 50%; translate: -50% 0;
    width: max-content; max-width: min(168px, 48vw); padding: 5px 8px;
    color: var(--px-ink); background: var(--px-paper);
    border: 2px solid var(--px-bark); box-shadow: 0 2px var(--px-ink);
    text-align: center; font-size: var(--small); font-weight: 700;
    pointer-events: none;
  }
  .tooltip-anchor:is(:hover, :focus-within) [role='tooltip'] { display: block; }
  @media (pointer: coarse) { .tooltip-anchor:hover:not(:focus-within) [role='tooltip'] { display: none; } }
</style>
