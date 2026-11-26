<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { SpriteName } from '$lib/sprites/art';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  let { title, eyebrow, icon, onClose, children, heading, class: className = '', wide = false, open = true }: {
    title: string;
    eyebrow?: string;
    icon?: SpriteName;
    onClose?: () => void;
    children: Snippet;
    heading?: Snippet<[titleId: string, title: string]>;
    wide?: boolean;
    open?: boolean;
    class?: string;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  const titleId = $props.id();
  $effect(() => {
    if (!open || !dialog) return;
    const modal = dialog;
    const previous = document.activeElement;
    modal.showModal();
    return () => {
      modal.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  });
</script>

<dialog bind:this={dialog} aria-labelledby={titleId}
  class:wide class={`fixed pixel-modal panel frame-corners pixel-enter ${className}`}
  oncancel={(event) => { event.preventDefault(); onClose?.(); }}>
  {#if heading}
    {@render heading(titleId, title)}
  {:else}
    <header>
      {#if icon}<div class="dialog-icon"><PixelSprite name={icon} scale={2.5} /></div>{/if}
      <div>
        {#if eyebrow}<div class="pixel-label">{eyebrow}</div>{/if}
        <h2 id={titleId}>{title}</h2>
      </div>
      {#if onClose}
        <button type="button" class="btn close" aria-label="Close dialog" onclick={onClose}>×</button>
      {/if}
    </header>
  {/if}
  {@render children()}
</dialog>

<style>
  .pixel-modal {
    position: fixed; inset: 0; margin: auto; width: min(calc(100% - 32px), 440px);
    max-height: calc(100dvh - 32px); overflow: auto; padding: 24px;
    color: var(--text); z-index: var(--z-overlay);
  }
  .pixel-modal.wide { width: min(calc(100% - 32px), 620px); }
  .pixel-modal::backdrop { background: #101d25cb; }
  header { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid var(--line); padding-bottom: 12px; margin-bottom: 16px; }
  h2 { font-size: 1.55em; font-weight: 850; line-height: 1.15; }
  .dialog-icon { display: grid; place-items: center; width: 52px; min-height: 48px; background: var(--px-deep); border: 2px solid var(--px-ink); }
  .close { margin-left: auto; align-self: start; font-size: 1.1em; }
</style>
