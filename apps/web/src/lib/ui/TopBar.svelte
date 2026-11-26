<script lang="ts">
  import type { Snippet } from 'svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';

  // The shared header for the lobby, online harbor, and game table.
  let { context, meta, actions, label = 'Main navigation', href = '/', element = $bindable() }: {
    context?: Snippet | undefined;
    element?: HTMLElement | undefined;
    meta?: Snippet;
    actions?: Snippet;
    label?: string;
    href?: string;
  } = $props();
</script>

<header class="top-bar" class:has-context={!!context} bind:this={element}>
  <div class="lead">
  <a {href} class="brand" aria-label="Catan home">
    <span class="crest"><PixelSprite name="ship" scale={1.6} /></span>
    <span class="wordmark">
      <PixelWord text="CATAN" />
      <span>The Island Table</span>
    </span>
  </a>
  {#if meta}<div class="meta">{@render meta()}</div>{/if}
  </div>
  {#if context}<div class="context">{@render context()}</div>{/if}
  <nav aria-label={label}>
    {#if actions}{@render actions()}{/if}
  </nav>
</header>

<style>
  .top-bar {
    display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px;
    min-height: 72px; margin-bottom: 20px; border-bottom: 2px solid var(--line-soft);
    box-shadow: 0 1px 0 #00000059;
  }
  /* Equal side columns keep a centre item on the page centre; it only shifts when a side would collide. */
  .top-bar.has-context { grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr); }
  .top-bar.has-context .lead { justify-self: start; }
  .top-bar.has-context nav { justify-self: end; }
  .lead { display: flex; align-items: center; gap: 18px; min-width: 0; }
  .meta { display: flex; min-width: 0; }
  .brand { display: flex; align-items: center; gap: 12px; width: fit-content; color: var(--px-gold); text-decoration: none; }
  .crest {
    display: grid; place-items: center; width: 42px; height: 40px;
    background: var(--surface-sunk); border: 2px solid var(--px-ink);
    box-shadow: inset 0 0 0 1px var(--px-wood), inset 0 -3px 0 var(--px-bark), var(--shadow-1);
    transition: transform var(--dur-1) var(--step-2);
  }
  .brand:hover .crest { transform: translateY(-2px); }
  .wordmark { display: grid; gap: 5px; }
  .wordmark :global(.pixel-word) { height: 16px; color: var(--px-gold); filter: drop-shadow(0 2px var(--px-bark)); }
  .wordmark span { color: var(--faint); font: 700 9.5px/1 var(--font-label); letter-spacing: .2em; text-transform: uppercase; white-space: nowrap; }
  .context { display: flex; justify-content: center; min-width: 0; }
  .context { grid-column: 2; }
  nav { grid-column: 3; display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; }
  nav :global(.btn) { min-height: 36px; padding: 4px 12px 6px; }
  nav :global(.btn.btn-icon) { min-height: 0; padding: 0; }
  @media (max-width: 670px) {
    .top-bar { grid-template-columns: minmax(0, 1fr) auto; min-height: 60px; gap: 8px 10px; margin-bottom: 12px; padding-block: 8px; }
    .context { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; }
    nav { grid-column: 2; grid-row: 1; }
    .context:empty { display: none; }
    .crest { width: 36px; height: 34px; }
    .wordmark :global(.pixel-word) { height: 13px; }
    .wordmark span { font-size: 8px; }
    nav { gap: 6px; }
    nav :global(.btn) { padding-inline: 9px; }
    nav :global(.btn.btn-icon) { padding: 0; }
    .brand { min-width: 0; }
    .lead { display: contents; }
    .meta { grid-column: 1 / -1; grid-row: 2; }
  }
  @media (max-width: 440px) {
    .wordmark span { display: none; }
  }
  @media (max-width: 380px) {
    .wordmark { display: none; }
  }
</style>
