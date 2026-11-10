<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import IslandScene from '$lib/sprites/IslandScene.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { DEFAULT_LANDSCAPE, landscapes, type Landscape } from '$lib/sprites/landscape';
  import SettingsButton from '$lib/ui/SettingsButton.svelte';
  import { getSettings } from '$lib/ui/settings.svelte';

  let { children, online = false }: { children: Snippet; online?: boolean } = $props();
  const scenes: Landscape[] = [DEFAULT_LANDSCAPE, 'golden-fields', 'timber-creek', 'shepherds-vale', 'snowbound-peaks', 'clay-canyon'];
  const settings = getSettings();
  const sceneInterval = 12_000;
  let sceneIndex = $state(0);
  const scene = $derived(scenes[sceneIndex]);
  let paused = $state(false);
  let pageVisible = $state(false);
  let systemReducedMotion = $state(false);
  const reducedMotion = $derived(systemReducedMotion || settings.reduced);

  onMount(() => {
    if (online) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      systemReducedMotion = preference.matches;
      pageVisible = !document.hidden;
    };
    sync();
    preference.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      preference.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  });

  $effect(() => {
    if (online || paused || reducedMotion || !pageVisible) return;
    const nextIndex = (sceneIndex + 1) % scenes.length;
    const nextArt = new Image();
    nextArt.src = landscapes[scenes[nextIndex]].sprite;
    const timer = setTimeout(() => { sceneIndex = nextIndex; }, sceneInterval);
    return () => clearTimeout(timer);
  });
</script>

<div class="lobby">
  <header class="lobby-header">
    <a href="/" class="wordmark" aria-label="Catan home">
      <span class="crest"><PixelSprite name="compass" scale={1.6} /></span>
      <span>THE ISLAND TABLE</span>
    </a>
    <nav aria-label="Lobby navigation">
      {#if online}<a href="/" class="btn">← Home</a>{/if}
      <SettingsButton />
    </nav>
  </header>

  <main class="lobby-grid">
    <section class="hero panel frame-corners" aria-label="Welcome to Catan">
      <div class="hero-art">
        {#key scene}<IslandScene {scene} paused={paused} />{/key}
      </div>
      <div class="hero-shade"></div>
      <div class="hero-copy">
        <div class="hero-label"><PixelSprite name="compass" scale={1} /> THE ISLAND AWAITS</div>
        <h1><span class="sr-only">Catan</span><PixelWord text="CATAN" /></h1>
        <div class="hero-subtitle">THE ISLAND TABLE</div>
      </div>
      {#if online}
        <div class="hero-coordinate"><span>01</span> · THE CATAN ARCHIPELAGO</div>
      {:else}
        <div class="scene-controls">
          <span>{landscapes[scene].name}</span>
          {#if !reducedMotion}
            <button type="button" class="btn" disabled={!pageVisible}
              aria-label={paused ? 'Resume background motion' : 'Pause background motion'}
              onclick={() => paused = !paused}>{paused ? 'Resume' : 'Pause'}</button>
          {/if}
        </div>
      {/if}
    </section>
    <div class="setup-panel panel frame-corners">
      {@render children()}
    </div>
  </main>
  <div class="lobby-footer" aria-label="Game information">
    <div><PixelSprite name="settlement" scale={2} /><span><b>Settle the island</b><small>Build across six distinct landscapes</small></span></div>
    <div><PixelSprite name="ship" scale={2.2} /><span><b>Trade at the harbor</b><small>Barter with rivals or sail to port</small></span></div>
    <div><PixelSprite name="crown" scale={2.2} /><span><b>Race for victory</b><small>Reach the table’s victory point target</small></span></div>
  </div>
</div>

<style>
  .lobby { width: min(100% - 48px, 1264px); margin-inline: auto; padding-bottom: 28px; }
  .lobby-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; height: 77px; border-bottom: 2px solid var(--line); margin-bottom: 28px; }
  .wordmark, nav { display: flex; align-items: center; gap: 10px; }
  .wordmark { color: var(--px-gold); text-decoration: none; font: 800 11px var(--font-label); letter-spacing: .14em; }
  .crest { display: grid; place-items: center; width: 37px; height: 37px; background: var(--px-deep); border: 2px solid var(--px-wood); box-shadow: inset 0 0 0 2px var(--px-ink); }
  .lobby-grid { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(310px, 1fr); gap: 20px; align-items: stretch; }
  .hero { position: relative; isolation: isolate; min-height: 460px; overflow: hidden; background: var(--px-ocean); }
  .hero-art { position: absolute; inset: 0; contain: strict; pointer-events: none; }
  .hero::after { box-shadow: inset 2px 2px var(--px-gold), inset -2px -2px var(--px-bark), 0 0 0 2px var(--px-ink); }
  .hero-shade { position: absolute; inset: 0; background: linear-gradient(#16252dbf, #16252d8c 30%, transparent 68%); box-shadow: inset 0 0 0 3px var(--px-bark), inset 0 0 64px #16252d80; pointer-events: none; }
  .hero-copy { position: relative; display: grid; justify-items: start; gap: 13px; padding: 30px; width: fit-content; color: var(--px-ivory); }
  .hero-label, .hero-subtitle, .hero-coordinate { display: flex; align-items: center; gap: 8px; color: var(--px-gold); font: 800 10px var(--font-label); letter-spacing: .17em; text-shadow: 2px 2px var(--px-ink); }
  .hero-label { background: var(--px-deep); border: 1px solid var(--px-wood); padding: 5px 8px; }
  h1 { line-height: 1; }
  h1 :global(.pixel-word) { height: clamp(42px, 6.5vw, 92px); color: var(--px-gold); filter: drop-shadow(3px 0 var(--px-bark)) drop-shadow(0 5px var(--px-bark)) drop-shadow(0 4px var(--px-ink)); }
  .hero-subtitle { color: var(--px-ivory); font-size: clamp(10px, 1.4vw, 16px); letter-spacing: .32em; }
  .hero-coordinate { position: absolute; bottom: 14px; left: 16px; color: var(--px-ivory); }
  .hero-coordinate span { color: var(--px-gold); }
  .scene-controls { position: absolute; bottom: 14px; left: 16px; right: 16px; display: flex; gap: 8px; align-items: center; }
  .scene-controls span { padding: 6px 9px; background: var(--px-deep); border: 1px solid var(--line); color: var(--px-ivory); }
  .setup-panel { padding: 24px; }
  .lobby-footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 20px; }
  .lobby-footer div { display: flex; align-items: center; gap: 12px; background: var(--panel); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line); padding: 12px; }
  .lobby-footer span { display: grid; }
  .lobby-footer b { color: var(--px-gold); }
  .lobby-footer small { color: var(--muted); }
  @media (max-width: 800px) {
    .lobby { width: calc(100% - 24px); max-width: 620px; }
    .lobby-header { height: 59px; margin-bottom: 14px; }
    .lobby-grid { grid-template-columns: minmax(0,1fr); gap: 14px; }
    .hero { min-height: 310px; }
    .hero-copy { padding: 20px; }
    .lobby-footer { margin-top: 14px; }
    .lobby-footer div { align-items: start; flex-direction: column; gap: 5px; padding: 8px; }
  }
  @media (max-width: 420px) {
    .setup-panel { padding: 16px; }
    .hero { min-height: 260px; }
  }
</style>
