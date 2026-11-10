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
  const sceneName = $derived(scene === DEFAULT_LANDSCAPE ? 'The Catan Archipelago' : landscapes[scene].name);
  onMount(() => {
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    const canRotate = () => !document.hidden && !motionPreference.matches && !settings.reduced;
    const nextIndex = () => (sceneIndex + 1) % scenes.length;
    const preloadNext = () => {
      const art = new Image();
      art.src = landscapes[scenes[nextIndex()]].sprite;
    };
    if (canRotate()) preloadNext();
    const timer = setInterval(() => {
      if (!canRotate()) return;
      sceneIndex = nextIndex();
      preloadNext();
    }, sceneInterval);
    return () => clearInterval(timer);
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

  <main class="lobby-grid" class:online>
    <section class="hero panel frame-corners" aria-label="Welcome to Catan">
      <div class="hero-art">
        {#key scene}<IslandScene {scene} />{/key}
      </div>
      <div class="hero-shade"></div>
      <div class="hero-copy">
        <div class="hero-label"><PixelSprite name="compass" scale={1} /> THE ISLAND AWAITS</div>
        <h1><span class="sr-only">Catan</span><PixelWord text="CATAN" /></h1>
        <div class="hero-subtitle">THE ISLAND TABLE</div>
      </div>
      <div class="hero-coordinate"><span>{String(sceneIndex + 1).padStart(2, '0')}</span> · {sceneName}</div>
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
  :global(html:has(.lobby)) { scrollbar-gutter: stable; }
  .lobby { width: min(100% - 48px, 1264px); margin-inline: auto; padding-bottom: 28px; }
  .lobby-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; height: 77px; border-bottom: 2px solid var(--line); margin-bottom: 28px; }
  .wordmark, nav { display: flex; align-items: center; gap: 10px; }
  .wordmark { color: var(--px-gold); text-decoration: none; font: 800 11px var(--font-label); letter-spacing: .14em; }
  .crest { display: grid; place-items: center; width: 37px; height: 37px; background: var(--px-deep); border: 2px solid var(--px-wood); box-shadow: inset 0 0 0 2px var(--px-ink); }
  .lobby-grid {
    --panel-height: 536px;
    --panel-height-large: 564px;
    --panel-height-extra-large: 604px;
    display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(310px, 1fr); gap: 20px; align-items: stretch;
  }
  :global([data-scale='large']) .lobby-grid { --panel-height: var(--panel-height-large); }
  :global([data-scale='extra-large']) .lobby-grid { --panel-height: var(--panel-height-extra-large); }
  .hero { position: relative; isolation: isolate; min-height: var(--panel-height); overflow: hidden; background: var(--px-ocean); }
  /* Keep the artwork stable as seats are added to an online room. */
  .online .hero { align-self: start; height: var(--panel-height); }
  .hero-art { position: absolute; inset: 0; contain: strict; pointer-events: none; }
  .hero::after { box-shadow: inset 2px 2px var(--px-gold), inset -2px -2px var(--px-bark), 0 0 0 2px var(--px-ink); }
  .hero-shade { position: absolute; inset: 0; background: linear-gradient(#16252dbf, #16252d8c 30%, transparent 68%); box-shadow: inset 0 0 0 3px var(--px-bark), inset 0 0 64px #16252d80; pointer-events: none; }
  .hero-copy { position: relative; display: grid; justify-items: start; gap: 13px; padding: 30px; width: fit-content; color: var(--px-ivory); }
  .hero-label, .hero-subtitle, .hero-coordinate { display: flex; align-items: center; gap: 8px; color: var(--px-gold); font: 800 10px var(--font-label); letter-spacing: .17em; text-shadow: 2px 2px var(--px-ink); }
  .hero-label { background: var(--px-deep); border: 1px solid var(--px-wood); padding: 5px 8px; }
  h1 { line-height: 1; }
  h1 :global(.pixel-word) { height: clamp(42px, 6.5vw, 92px); color: var(--px-gold); filter: drop-shadow(3px 0 var(--px-bark)) drop-shadow(0 5px var(--px-bark)) drop-shadow(0 4px var(--px-ink)); }
  .hero-subtitle { color: var(--px-ivory); font-size: clamp(10px, 1.4vw, 16px); letter-spacing: .32em; }
  .hero-coordinate { position: absolute; bottom: 14px; left: 16px; color: var(--px-ivory); text-transform: uppercase; }
  .hero-coordinate span { color: var(--px-gold); }
  .setup-panel { min-height: var(--panel-height); padding: 24px; }
  @media (width > 800px) {
    .setup-panel:has(> :global(.room-setup)) { padding-block-end: 7px; }
  }
  .lobby-footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 20px; }
  .lobby-footer div { display: flex; align-items: center; gap: 12px; background: var(--panel); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line); padding: 12px; }
  .lobby-footer span { display: grid; }
  .lobby-footer b { color: var(--px-gold); }
  .lobby-footer small { color: var(--muted); }
  @media (max-width: 1200px) {
    .lobby-grid {
      --panel-height: 584px;
      --panel-height-large: 632px;
      --panel-height-extra-large: 696px;
    }
  }
  @media (max-width: 800px) {
    .lobby { width: calc(100% - 24px); max-width: 620px; }
    .lobby-header { height: 59px; margin-bottom: 14px; }
    .lobby-grid { grid-template-columns: minmax(0,1fr); gap: 14px; }
    .hero, .online .hero { height: 310px; min-height: 0; }
    .setup-panel { min-height: 0; }
    .hero-copy { padding: 20px; }
    .lobby-footer { margin-top: 14px; }
    .lobby-footer div { align-items: start; flex-direction: column; gap: 5px; padding: 8px; }
  }
  @media (max-width: 420px) {
    .setup-panel { padding: 16px; }
    .hero, .online .hero { height: 260px; }
  }
</style>
