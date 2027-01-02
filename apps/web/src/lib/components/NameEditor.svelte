<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { MAX_PLAYER_NAME_LENGTH } from '$lib/game/playerName';
  import PixelButton from '$lib/ui/PixelButton.svelte';

  let { name, disabled = false, onSave, children }: {
    name: string;
    disabled?: boolean;
    onSave: (name: string) => void;
    /** How the name reads while it is not being edited. */
    children: Snippet;
  } = $props();

  let editing = $state(false);
  let draft = $state('');
  let root: HTMLDivElement;

  async function open() {
    draft = name;
    editing = true;
    await tick();
    root.querySelector('input')?.select();
  }

  async function close() {
    editing = false;
    await tick();
    root.querySelector('button')?.focus();
  }

  function save() {
    const next = draft.trim();
    if (!next || disabled) return;
    if (next !== name) onSave(next);
    void close();
  }
</script>

<div class="name-editor" bind:this={root}>
  {#if editing}
    <form onsubmit={(event) => { event.preventDefault(); save(); }}>
      <input bind:value={draft} aria-label="Your name" maxlength={MAX_PLAYER_NAME_LENGTH} autocomplete="nickname"
        onkeydown={(event) => { if (event.key === 'Escape') void close(); }} />
      <PixelButton type="submit" primary class="btn-sm" disabled={disabled || !draft.trim()}>Save</PixelButton>
      <PixelButton class="btn-sm btn-ghost" onclick={close}>Cancel</PixelButton>
    </form>
  {:else}
    {@render children()}
    <PixelButton class="btn-sm" {disabled} onclick={open}>Edit name</PixelButton>
  {/if}
</div>

<style>
  .name-editor, form { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
  input { flex: 1; width: 0; min-width: 0; }
</style>
