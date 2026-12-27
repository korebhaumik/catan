<script lang="ts">
  import '../app.css';
  import { dev } from '$app/environment';
  import { base } from '$app/paths';
  import { onNavigate } from '$app/navigation';
  import { PORTRAIT_COLORS } from '@catan/game-engine';
  import { onMount } from 'svelte';
  import { createSettings } from '$lib/ui/settings.svelte';
  import { bindAudioGestures, configureAudio } from '$lib/audio/mixer';

  let { children } = $props();
  const settings = createSettings();
  let ready = $state(false);

  onMount(() => {
    if (!dev && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register(`${base}/service-worker.js`, { updateViaCache: 'none' }).catch((error) => {
        console.warn('Could not enable offline play:', error);
      });
    }
    try {
      const saved = JSON.parse(localStorage.getItem('catan.ui') ?? '{}');
      for (const key of ['sound', 'ambience', 'reduced', 'patterns', 'particles', 'evening', 'isometric'] as const) {
        if (typeof saved[key] === 'boolean') settings[key] = saved[key];
      }
      if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100) {
        settings.volume = saved.volume;
      }
      // The old 1× setting was saved automatically. Let it pick up the new default.
      switch (saved.scale) {
        case 'standard': settings.scale = 'standard'; break;
        case 'large':
        case 2: settings.scale = 'large'; break;
        case 'extra-large':
        case 3: settings.scale = 'extra-large'; break;
      }
      if (Number.isInteger(saved.portrait) && PORTRAIT_COLORS[saved.portrait]) settings.portrait = saved.portrait;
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

  // Stepped cross-fade between screens where the browser supports view transitions.
  onNavigate((navigation) => {
    if (!document.startViewTransition || settings.reduced || navigation.from?.url.pathname === navigation.to?.url.pathname) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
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
