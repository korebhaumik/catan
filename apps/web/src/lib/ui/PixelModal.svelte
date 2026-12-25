<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { SpriteName } from '$lib/sprites/art';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  let { title, eyebrow, icon, onClose, children, heading, actions, class: className = '', wide = false, open = true }: {
    title: string;
    eyebrow?: string;
    icon?: SpriteName;
    onClose?: () => void;
    children: Snippet;
    heading?: Snippet<[titleId: string, title: string]>;
    /** Compact status and controls shown in the header, before the close button. */
    actions?: Snippet;
    wide?: boolean;
    open?: boolean;
    class?: string;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let closeButton = $state<HTMLButtonElement>();
  const titleId = $props.id();
  $effect(() => {
    if (!open || !dialog) return;
    const modal = dialog;
    const previous = document.activeElement;
    modal.showModal();
    // Header actions come first in the DOM; keep the initial focus on the harmless close button.
    if (actions) closeButton?.focus();
    return () => {
      modal.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  });
</script>

<dialog bind:this={dialog} aria-labelledby={titleId}
  class:wide class={`fixed pixel-modal panel panel-timber frame-corners pixel-enter ${className}`}
  oncancel={(event) => { event.preventDefault(); onClose?.(); }}>
  {#if heading}
    {@render heading(titleId, title)}
  {:else}
    <header>
      {#if icon}<div class="dialog-icon"><PixelSprite name={icon} scale={2.5} /></div>{/if}
      <div class="titles">
        {#if eyebrow}<div class="eyebrow">{eyebrow}</div>{/if}
        <h2 id={titleId}>{title}</h2>
      </div>
      {#if actions}<div class="actions">{@render actions()}</div>{/if}
      {#if onClose}
        <button bind:this={closeButton} type="button" class="btn btn-sm btn-ghost close" aria-label="Close dialog" onclick={onClose}>
          <svg viewBox="0 0 10 10" width="10" height="10" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M0 0h2v2H0zM2 2h2v2H2zM4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM8 0h2v2H8zM6 2h2v2H6zM2 6h2v2H2zM0 8h2v2H0z"/></svg>
        </button>
      {/if}
    </header>
  {/if}
  {@render children()}
</dialog>

<style>
  .pixel-modal {
    position: fixed; inset: 0; margin: auto; width: min(calc(100% - 32px), 460px);
    max-height: calc(100dvh - 32px); overflow: auto; padding: 22px 24px 24px;
    color: var(--text); z-index: var(--z-overlay); overscroll-behavior: contain;
  }
  .pixel-modal.wide { width: min(calc(100% - 32px), 640px); }
  .pixel-modal::backdrop { background: #0a1419d9; animation: backdrop-in var(--dur-2) var(--step-2); }
  header {
    display: flex; align-items: center; gap: 14px; margin: -2px 0 18px; padding-bottom: 14px;
    border-bottom: 2px solid var(--line-soft);
  }
  .titles { display: grid; gap: 3px; min-width: 0; }
  h2 { font-size: var(--fs-h2); font-weight: 850; line-height: 1.15; letter-spacing: -.01em; }
  .dialog-icon {
    display: grid; place-items: center; flex: none; width: 52px; min-height: 48px;
    background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft), inset 0 -3px 0 var(--px-amber);
  }
  .actions { display: flex; align-items: center; gap: 12px; margin-left: auto; }
  .actions + .close { margin-left: 0; align-self: center; width: 40px; min-height: 40px; }
  .close { flex: none; margin-left: auto; align-self: start; width: 36px; min-height: 36px; padding: 0; color: var(--muted); }
  .close:hover { color: var(--text); }
  @media (max-width: 420px) {
    .pixel-modal { padding: 16px; width: calc(100% - 20px); }
    .pixel-modal.wide { width: calc(100% - 20px); }
    header { gap: 10px; margin-bottom: 14px; padding-bottom: 12px; }
    .dialog-icon { width: 44px; min-height: 42px; }
  }
</style>
