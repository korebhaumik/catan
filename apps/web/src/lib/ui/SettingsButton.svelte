<script lang="ts">
  import { onMount } from 'svelte';
  import { getSettings } from './settings.svelte';
  import { configureAudio, playCue, unlockAudio } from '$lib/audio/mixer';
  import PixelButton from './PixelButton.svelte';
  import PixelModal from './PixelModal.svelte';

  const settings = getSettings();
  let open = $state(false);
  let ready = $state(false);
  onMount(() => { ready = true; });

  function preview() {
    configureAudio(settings);
    unlockAudio();
    playCue('ready');
  }
</script>

<PixelButton icon="menu" disabled={!ready} aria-label="Settings" title="Settings" onclick={() => open = true}>Settings</PixelButton>

{#if open}
  <PixelModal title="Settings" eyebrow="Table options" icon="menu" onClose={() => open = false}>
    <div class="preferences">
      <label><span>Game audio</span><input type="checkbox" checked={settings.sound} onchange={(event) => {
        settings.sound = event.currentTarget.checked;
        configureAudio(settings);
        if (settings.sound) preview();
      }} /></label>
      <label class="volume">
        <span>Volume <output>{settings.volume}%</output></span>
        <input type="range" min="0" max="100" bind:value={settings.volume} disabled={!settings.sound} />
      </label>
      <label><span>Harbor ambience</span><input type="checkbox" bind:checked={settings.ambience} disabled={!settings.sound} /></label>
      <PixelButton icon="hourglass" disabled={!settings.sound || settings.volume === 0} onclick={preview}>Test sound</PixelButton>
      <label><span>Reduce motion</span><input type="checkbox" bind:checked={settings.reduced} /></label>
      <label><span>Colorblind-safe colors &amp; marks</span><input type="checkbox" bind:checked={settings.patterns} /></label>
      <label><span>Ambient particles</span><input type="checkbox" bind:checked={settings.particles} /></label>
      <label><span>Evening at sea</span><input type="checkbox" bind:checked={settings.evening} /></label>
      <label><span>Interface scale</span>
        <select bind:value={settings.scale}>
          <option value="compact">90% (default)</option>
          <option value="standard">100%</option>
          <option value="large">Large text</option>
          <option value="extra-large">Extra large text</option>
        </select>
      </label>
    </div>
  </PixelModal>
{/if}

<style>
  .preferences { display: grid; gap: 4px; }
  label { display: flex; justify-content: space-between; align-items: center; min-height: 40px; padding: 4px 8px; background: var(--panel-2); gap: 12px; }
  input[type='checkbox'] { width: 18px; height: 18px; }
  input[type='range'] { width: min(42%, 128px); accent-color: var(--px-gold); }
  output { color: var(--accent); margin-left: 4px; font-variant-numeric: tabular-nums; }
</style>
