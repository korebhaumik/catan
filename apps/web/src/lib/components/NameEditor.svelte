<script lang="ts">
  import { onDestroy, tick, type Snippet } from 'svelte';
  import { MAX_PLAYER_NAME_LENGTH, randomPlayerName } from '$lib/game/playerName';
  import PixelIcon, { type PixelIconName } from '$lib/ui/PixelIcon.svelte';
  import { getSettings, prefersReducedMotion } from '$lib/ui/settings.svelte';

  let { name, note, disabled = false, onSave, portrait, marker }: {
    name: string;
    /** What the portrait shows in pictures, such as "You, Host", for screen readers. */
    note: string;
    disabled?: boolean;
    onSave: (name: string) => void;
    portrait: Snippet;
    marker?: Snippet;
  } = $props();

  const settings = getSettings();
  const ROLL_STEPS = 7;
  const ROLL_STEP_MS = 55;

  let editing = $state(false);
  let draft = $state('');
  /** The name last sent, until the room shows it. */
  let sent = $state<string | null>(null);
  let rolled = $state('');
  let rolling = $state(false);
  let root: HTMLFormElement;
  let input = $state<HTMLInputElement>();
  let rollTimer: ReturnType<typeof setInterval> | undefined;

  function stopRoll() {
    clearInterval(rollTimer);
    rolling = false;
  }
  onDestroy(stopRoll);

  async function open() {
    draft = name;
    sent = null;
    rolled = '';
    editing = true;
    await tick();
    input?.select();
  }

  async function close(refocus = true) {
    stopRoll();
    sent = null;
    editing = false;
    await tick();
    if (refocus) root.querySelector('button')?.focus();
  }

  // Stay open until the room shows the new name, so a dropped connection never loses what was typed.
  $effect(() => {
    if (sent === null || name !== sent) return;
    if (draft.trim() === sent) void close(root.contains(document.activeElement));
    else sent = null;
  });

  function save() {
    const next = draft.trim();
    if (!next || disabled) return;
    stopRoll();
    sent = next;
    if (next !== name) onSave(next);
  }

  /** Flick through a few names before settling on one, like a die coming to rest. */
  function roll() {
    stopRoll();
    let left = prefersReducedMotion(settings) ? 1 : ROLL_STEPS;
    const step = () => {
      draft = randomPlayerName();
      left -= 1;
      if (left > 0) return;
      stopRoll();
      rolled = draft;
    };
    rolling = left > 1;
    if (rolling) rollTimer = setInterval(step, ROLL_STEP_MS);
    step();
  }
</script>

{#snippet tool(icon: PixelIconName, label: string, kind: string, onclick?: () => void, off = false)}
  <button type={onclick ? 'button' : 'submit'} class={`tool ${kind}`} class:rolling={kind === 'roll' && rolling}
    aria-label={label} title={label} disabled={off} {onclick}><PixelIcon name={icon} size={16} /></button>
{/snippet}

<form class="name-row" class:editing bind:this={root} onsubmit={(event) => { event.preventDefault(); save(); }}>
  <span class="portrait">{@render portrait()}</span>
  <span class="identity">
    {@render marker?.()}
    {#if editing}
      <input class="name" bind:this={input} bind:value={draft} aria-label="Your name" maxlength={MAX_PLAYER_NAME_LENGTH}
        autocomplete="nickname" spellcheck="false" oninput={stopRoll}
        onkeydown={(event) => { if (event.key === 'Escape') void close(); }} />
    {:else}
      <strong class="name">{name}</strong>
    {/if}
    <span class="sr-only">{note}</span>
  </span>
  {#if editing}
    <span class="tools">
      {@render tool('die', 'Roll a random name', 'roll', roll)}
      {@render tool('check', 'Save name', 'save', undefined, disabled || !draft.trim())}
      {@render tool('cross', 'Cancel', 'cancel', () => void close())}
    </span>
    <span class="sr-only" aria-live="polite">{rolled}</span>
  {:else}
    {@render tool('pencil', 'Edit name', 'edit', open, disabled)}
  {/if}
</form>

<style>
  .name-row {
    position: relative; display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; min-height: 46px; padding-left: 8px;
    background: linear-gradient(90deg, color-mix(in srgb, var(--seat-color, var(--line)) 16%, transparent), transparent 70%);
    box-shadow: inset 3px 0 0 var(--seat-color, var(--line));
  }
  .name-row:has(.edit:hover:not(:disabled)), .editing { background-color: var(--panel-3); }
  /* A frame in the seat color marks your own portrait. */
  .portrait {
    position: relative; display: grid; place-items: center; flex: none; width: 36px; height: 34px;
    background: var(--surface-sunk); box-shadow: 0 0 0 2px var(--seat-color, var(--line-strong));
  }
  .identity { position: relative; display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; }

  /* The label and the field share one set of metrics, so the name never moves when it becomes editable. */
  .identity .name {
    flex: 1; width: 0; min-width: 0; height: 1.5em; min-height: 0; padding: 0; border: 0;
    overflow: hidden; color: var(--text); background: none; font: 700 var(--body)/1.5 var(--font-body);
    text-overflow: ellipsis; white-space: nowrap;
  }
  .identity input.name, .identity input.name:hover, .identity input.name:focus-visible {
    padding-bottom: 2px; outline: none; box-shadow: none; caret-color: var(--px-gold);
    background: repeating-linear-gradient(90deg, var(--seat-color, var(--px-gold)) 0 4px, transparent 4px 6px) bottom / 100% 2px no-repeat;
  }

  .tools { display: flex; align-self: stretch; flex: none; animation: arrive var(--dur-2) var(--step-4); }
  .tool {
    display: grid; place-items: center; align-self: stretch; flex: none; width: 36px;
    color: var(--muted); background: none; border: 0;
  }
  .tool:hover:not(:disabled) { color: var(--text); background: #ffffff12; }
  .tool:active:not(:disabled) { background: #00000033; }
  .tool:focus-visible { outline-offset: -3px; }
  .save:not(:disabled), .save:hover:not(:disabled) { color: var(--px-gold); }
  .cancel:hover:not(:disabled) { color: var(--danger); }
  /* The whole row opens the editor; the pencil only marks it. */
  .edit { width: 42px; }
  .edit::after { position: absolute; inset: 0; content: ''; }
  .edit:hover:not(:disabled) { color: var(--px-gold); background: none; }
  .rolling { color: var(--px-gold); }
  .rolling :global(svg) { animation: tumble calc(var(--dur-2) * 2) var(--step-4) infinite; }
  @keyframes arrive { from { opacity: 0; transform: translateX(8px); } }
  @keyframes tumble { to { transform: rotate(360deg); } }
</style>
