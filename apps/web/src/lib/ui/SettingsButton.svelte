<script lang="ts">
  import { onMount } from 'svelte';
  import { getSettings } from './settings.svelte';
  import { configureAudio, playCue, unlockAudio } from '$lib/audio/mixer';
  import PixelButton from './PixelButton.svelte';
  import PixelModal from './PixelModal.svelte';
  import PixelIcon from './PixelIcon.svelte';

  /** Square gear button for the game header; other screens keep the labelled button. */
  let { iconOnly = false }: { iconOnly?: boolean } = $props();

  const settings = getSettings();
  const id = $props.id();
  let open = $state(false);
  let ready = $state(false);
  onMount(() => { ready = true; });

  function preview() {
    configureAudio(settings);
    unlockAudio();
    playCue('ready');
  }
</script>

{#if iconOnly}
  <PixelButton class="btn-icon" disabled={!ready} aria-label="Settings" title="Settings" onclick={() => open = true}><PixelIcon name="gear" /></PixelButton>
{:else}
  <PixelButton icon="menu" disabled={!ready} aria-label="Settings" title="Settings" onclick={() => open = true}>Settings</PixelButton>
{/if}

{#snippet toggle(key: 'ambience' | 'evening' | 'isometric' | 'particles' | 'reduced' | 'patterns', name: string, note?: string, disabled = false)}
  <label class="row" class:disabled>
    <span class="about">
      <span class="name" id={`${id}-${key}`}>{name}</span>
      {#if note}<small id={`${id}-${key}-note`}>{note}</small>{/if}
    </span>
    <input type="checkbox" class="switch" bind:checked={settings[key]} {disabled}
      aria-labelledby={`${id}-${key}`} aria-describedby={note ? `${id}-${key}-note` : undefined} />
  </label>
{/snippet}

{#if open}
  <PixelModal title="Settings" onClose={() => open = false}>
    <section aria-labelledby={`${id}-sound`}>
      <h3 id={`${id}-sound`}>Sound</h3>
      <label class="row"><span class="name">Game audio</span><input type="checkbox" class="switch" checked={settings.sound} onchange={(event) => {
        settings.sound = event.currentTarget.checked;
        configureAudio(settings);
        if (settings.sound) preview();
      }} /></label>
      <!-- Letting go of the slider plays a sample at the new level. -->
      <label class="row" for={id} class:disabled={!settings.sound}>
        <span class="name">Volume</span>
        <output aria-hidden="true">{settings.volume}%</output>
        <input {id} type="range" min="0" max="100" bind:value={settings.volume} onchange={preview}
          style:--volume={`${settings.volume}%`} disabled={!settings.sound} />
      </label>
      {@render toggle('ambience', 'Harbor ambience', 'Sea sounds in the background', !settings.sound)}
    </section>
    <section aria-labelledby={`${id}-display`}>
      <h3 id={`${id}-display`}>Display</h3>
      <label class="row"><span class="name">Interface scale</span>
        <select bind:value={settings.scale}>
          <option value="compact">Small (default)</option>
          <option value="standard">Standard</option>
          <option value="large">Large</option>
          <option value="extra-large">Extra large</option>
        </select>
      </label>
      {@render toggle('isometric', 'Isometric view', 'A living 3D island in place of the flat map')}
      {@render toggle('evening', 'Evening at sea', 'Rose light on the land and a deep navy sea')}
      {@render toggle('particles', 'Ambient particles', 'Drifting leaves and other small effects')}
    </section>
    <section aria-labelledby={`${id}-access`}>
      <h3 id={`${id}-access`}>Accessibility</h3>
      {@render toggle('reduced', 'Reduce motion', 'Turns off animations')}
      {@render toggle('patterns', 'Colorblind-safe colors & marks', 'Adds symbols to cards and pieces')}
    </section>
  </PixelModal>
{/if}

<style>
  section + section { margin-top: 20px; }
  h3 { padding-bottom: 6px; color: var(--accent); font-size: var(--body); font-weight: 800; line-height: 1.2; border-bottom: 2px solid var(--line-soft); }
  .row { display: flex; align-items: center; gap: 14px; min-height: 48px; padding: 6px 0; cursor: pointer; }
  .row + .row { border-top: 1px solid var(--line-soft); }
  .row.disabled { cursor: not-allowed; }
  .row.disabled :is(.name, small, output) { color: var(--faint); }
  .about { display: grid; gap: 1px; flex: 1; min-width: 0; }
  .name { flex: 1; min-width: 0; font-size: var(--body); font-weight: 650; line-height: 1.25; }
  small { color: var(--muted); font-size: var(--small); line-height: 1.3; }
  .row input[type='checkbox'] { flex: none; }
  select { flex: none; min-width: 168px; }
  input[type='range'] { flex: none; width: 168px; height: 36px; accent-color: var(--px-gold); }
  input[type='range']:disabled { opacity: .56; }
  @media (forced-colors: none) {
    input[type='range'] {
      --thumb-width: 16px;
      appearance: none;
      background: linear-gradient(to right, var(--px-gold) var(--volume), var(--surface-sunk) var(--volume))
        center / calc(100% - var(--thumb-width)) 8px no-repeat;
    }
    input[type='range']::-webkit-slider-thumb {
      appearance: none;
      width: var(--thumb-width);
      height: 20px;
      border: 2px solid var(--px-ink);
      background: var(--px-gold);
      box-shadow: inset 0 2px var(--px-ivory), inset 0 -2px var(--px-amber);
    }
    input[type='range']::-moz-range-thumb {
      box-sizing: border-box;
      width: var(--thumb-width);
      height: 20px;
      border: 2px solid var(--px-ink);
      border-radius: 0;
      background: var(--px-gold);
      box-shadow: inset 0 2px var(--px-ivory), inset 0 -2px var(--px-amber);
    }
  }
  output { flex: none; color: var(--muted); font: 700 var(--small) var(--font-label); font-variant-numeric: tabular-nums; }
  @media (max-width: 420px) {
    select { min-width: 0; max-width: 55%; }
    input[type='range'] { width: 40%; }
  }
</style>
