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
  const volumeId = $props.id();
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

{#if open}
  <PixelModal title="Settings" eyebrow="Table options" icon="menu" onClose={() => open = false}>
    <div class="preferences">
      <section aria-labelledby={`${volumeId}-sound`}>
        <h3 class="eyebrow" id={`${volumeId}-sound`}>Sound</h3>
        <div class="rows">
          <label><span>Game audio</span><input type="checkbox" class="switch" checked={settings.sound} onchange={(event) => {
            settings.sound = event.currentTarget.checked;
            configureAudio(settings);
            if (settings.sound) preview();
          }} /></label>
          <label for={volumeId} class:disabled={!settings.sound}>
            <span>Volume <output aria-hidden="true">{settings.volume}%</output></span>
            <input id={volumeId} type="range" min="0" max="100" bind:value={settings.volume}
              style:--volume={`${settings.volume}%`} disabled={!settings.sound} />
          </label>
          <label class:disabled={!settings.sound}><span>Harbor ambience</span><input type="checkbox" class="switch" bind:checked={settings.ambience} disabled={!settings.sound} /></label>
        </div>
        <PixelButton class="btn-sm test-sound" icon="hourglass" disabled={!settings.sound || settings.volume === 0} onclick={preview}>Test sound</PixelButton>
      </section>
      <section aria-labelledby={`${volumeId}-display`}>
        <h3 class="eyebrow" id={`${volumeId}-display`}>Display</h3>
        <div class="rows">
          <label><span>Interface scale</span>
            <select bind:value={settings.scale}>
              <option value="compact">90% (default)</option>
              <option value="standard">100%</option>
              <option value="large">Large text</option>
              <option value="extra-large">Extra large text</option>
            </select>
          </label>
          <label><span>Ambient particles</span><input type="checkbox" class="switch" bind:checked={settings.particles} /></label>
          <label><span>Evening at sea</span><input type="checkbox" class="switch" bind:checked={settings.evening} /></label>
        </div>
      </section>
      <section aria-labelledby={`${volumeId}-access`}>
        <h3 class="eyebrow" id={`${volumeId}-access`}>Accessibility</h3>
        <div class="rows">
          <label><span>Reduce motion</span><input type="checkbox" class="switch" bind:checked={settings.reduced} /></label>
          <label><span>Colorblind-safe colors &amp; marks</span><input type="checkbox" class="switch" bind:checked={settings.patterns} /></label>
        </div>
      </section>
    </div>
  </PixelModal>
{/if}

<style>
  .preferences { display: grid; gap: 18px; }
  section { display: grid; gap: 8px; }
  .rows { display: grid; gap: 2px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  label { display: flex; justify-content: space-between; align-items: center; min-height: 46px; padding: 4px 12px; background: var(--panel-2); gap: 12px; font-weight: 650; cursor: pointer; }
  label:hover { background: var(--panel-3); }
  label.disabled { color: var(--faint); }
  select { min-width: 168px; }
  section :global(.test-sound) { justify-self: start; }
  input[type='range'] { width: min(55%, 176px); height: 40px; accent-color: var(--px-gold); }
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
  output { color: var(--accent); margin-left: 6px; font: 700 var(--small) var(--font-label); font-variant-numeric: tabular-nums; }
  @media (max-width: 420px) { select { min-width: 0; max-width: 55%; } }
</style>
