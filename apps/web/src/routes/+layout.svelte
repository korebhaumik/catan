<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { createSettings } from '$lib/ui/settings.svelte';
  import { bindAudioGestures, configureAudio } from '$lib/audio/mixer';

  let { children } = $props();
  const settings = createSettings();
  let ready = $state(false);

  onMount(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('catan.ui') ?? '{}');
      for (const key of ['sound', 'ambience', 'reduced', 'patterns', 'particles', 'evening'] as const) {
        if (typeof saved[key] === 'boolean') settings[key] = saved[key];
      }
      if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100) {
        settings.volume = saved.volume;
      }
      if ([1, 2, 3].includes(saved.scale)) settings.scale = saved.scale;
      if ([0, 1, 2, 3].includes(saved.portrait)) settings.portrait = saved.portrait;
    } catch {
      // Preferences are optional in private sessions.
    }
    ready = true;
    configureAudio(settings);
    return bindAudioGestures();
  });

  $effect(() => {
    if (ready) configureAudio(settings);
  });

  $effect(() => {
    if (!ready) return;
    const snapshot = JSON.stringify(settings);
    try { localStorage.setItem('catan.ui', snapshot); } catch { /* storage unavailable */ }
  });
</script>

<div class="app-surface" data-motion={settings.reduced ? 'reduced' : 'full'}
  data-palette={settings.patterns ? 'patterns' : 'default'} data-scale={settings.scale}>
  {@render children()}
</div>
