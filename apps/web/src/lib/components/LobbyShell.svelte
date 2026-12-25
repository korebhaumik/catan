<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import IslandScene from '$lib/sprites/IslandScene.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { DEFAULT_LANDSCAPE, landscapes, type Landscape } from '$lib/sprites/landscape';
  import SettingsButton from '$lib/ui/SettingsButton.svelte';
  import TopBar from '$lib/ui/TopBar.svelte';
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
  <TopBar label="Lobby navigation">
    {#snippet actions()}
      {#if online}<a href="/" class="btn btn-ghost"><span aria-hidden="true">←</span> Home</a>{/if}
      <SettingsButton />
    {/snippet}
  </TopBar>

  <main class="lobby-grid" class:online>
    <section class="hero panel panel-timber frame-corners" aria-label="Welcome to Catan">
      <div class="hero-art">
        {#key scene}<IslandScene {scene} />{/key}
      </div>
      <div class="hero-shade"></div>
      <div class="hero-copy">
        <h1><span class="sr-only">Catan</span><PixelWord text="CATAN" /></h1>
        <div class="hero-subtitle">THE ISLAND TABLE</div>
      </div>
      <div class="hero-footer">
        <div class="hero-coordinate"><span>{String(sceneIndex + 1).padStart(2, '0')}</span> · {sceneName}</div>
        <div class="scene-dots" aria-hidden="true">
          {#each scenes as item, index (item)}<i class:current={index === sceneIndex}></i>{/each}
        </div>
      </div>
    </section>
    <div class="setup-panel panel panel-timber frame-corners">
      {@render children()}
    </div>
  </main>
  <div class="lobby-footer" aria-label="Game information">
    <div class="feature"><span class="feature-icon"><PixelSprite name="settlement" scale={1.6} /></span><span><b>Settle the island</b><small>Build across six distinct landscapes</small></span></div>
    <div class="feature"><span class="feature-icon"><PixelSprite name="ship" scale={1.7} /></span><span><b>Trade at the harbor</b><small>Barter with rivals or sail to port</small></span></div>
    <div class="feature"><span class="feature-icon"><PixelSprite name="crown" scale={1.7} /></span><span><b>Race for victory</b><small>Reach the table’s victory point target</small></span></div>
  </div>
</div>

<style>
  :global(html:has(.lobby)) { scrollbar-gutter: stable; }
  .lobby { width: min(100% - 48px, 1264px); margin-inline: auto; padding-bottom: 28px; }
  .lobby-grid {
    /* Tall enough for the home setup at each text size, so home and online match. */
    --panel-height: 584px;
    --panel-height-large: 600px;
    --panel-height-extra-large: 616px;
    display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(310px, 1fr); gap: 22px; align-items: stretch;
  }
  :global([data-scale='large']) .lobby-grid { --panel-height: var(--panel-height-large); }
  :global([data-scale='extra-large']) .lobby-grid { --panel-height: var(--panel-height-extra-large); }
  .hero { position: relative; isolation: isolate; min-height: var(--panel-height); overflow: hidden; background: var(--px-ocean); }
  /* Keep the artwork stable as seats are added to an online room. */
  .online .hero { align-self: start; height: var(--panel-height); }
  .hero-art { position: absolute; inset: 0; contain: strict; pointer-events: none; }
  .hero::after { box-shadow: inset 1px 1px var(--px-gold), inset -1px -1px var(--px-bark), 0 0 0 2px var(--px-ink); }
  .hero-shade {
    position: absolute; inset: 0; pointer-events: none;
    /* Shade only the wordmark and the caption, so the scene keeps its own colors. */
    background: radial-gradient(ellipse 62% 46% at 18% 12%, #111c2299, transparent), linear-gradient(transparent 76%, #111c22d9);
    /* The art covers the panel's inner timber ring. Draw it again on top. */
    box-shadow: inset 0 0 0 2px var(--px-wood), inset 0 0 0 4px var(--px-ink);
  }
  .hero-copy { position: relative; display: grid; justify-items: start; gap: 16px; padding: 34px 32px; width: fit-content; color: var(--px-ivory); }
  .hero-subtitle, .hero-coordinate { display: flex; align-items: center; gap: 8px; color: var(--px-gold); font: 800 10.5px var(--font-label); letter-spacing: .17em; text-shadow: 2px 2px var(--px-ink); }
  h1 { line-height: 1; }
  h1 :global(.pixel-word) { height: clamp(42px, 6.5vw, 92px); color: var(--px-gold); filter: drop-shadow(3px 0 var(--px-bark)) drop-shadow(0 5px var(--px-bark)) drop-shadow(0 4px var(--px-ink)); }
  .hero-subtitle { color: var(--px-ivory); font-size: clamp(10px, 1.4vw, 16px); letter-spacing: .32em; }
  .hero-footer { position: absolute; inset: auto 32px 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .hero-coordinate { color: var(--px-ivory); text-transform: uppercase; }
  .hero-coordinate span { color: var(--px-gold); }
  .scene-dots { display: flex; gap: 5px; }
  .scene-dots i { width: 8px; height: 8px; background: #fff0cc4d; box-shadow: 0 0 0 1px var(--px-ink); transition: background-color var(--dur-2) var(--step-2), width var(--dur-2) var(--step-2); }
  .scene-dots i.current { width: 20px; background: var(--px-gold); }
  .setup-panel { min-height: var(--panel-height); padding: 26px 26px 24px; display: flex; flex-direction: column; }
  @media (width > 800px) {
    .setup-panel:has(> :global(.room-setup)) { padding-block-end: 7px; }
  }
  .lobby-footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 22px; }
  .lobby-footer .feature { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 2px solid var(--line-soft); }
  .feature-icon { display: grid; place-items: center; flex: none; width: 44px; height: 40px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft); }
  .lobby-footer span:not(.feature-icon) { display: grid; gap: 1px; }
  .lobby-footer b { color: var(--px-gold); font-weight: 800; }
  .lobby-footer small { color: var(--muted); font-size: var(--small); }
  @media (max-width: 1200px) {
    .lobby-grid {
      --panel-height-large: 632px;
      --panel-height-extra-large: 696px;
    }
  }
  /* The setup stacks its options button below this width. */
  @media (max-width: 1080px) {
    .lobby-grid {
      --panel-height: 624px;
      --panel-height-large: 652px;
    }
  }
  /* Spare height is shared above and below the panels instead of pooling at the bottom. */
  @media (width > 800px) {
    .lobby { display: flex; flex-direction: column; min-height: calc(100dvh / var(--interface-zoom)); }
    .lobby-grid { margin-top: auto; }
    .lobby-footer { margin-bottom: auto; }
  }
  @media (max-width: 800px) {
    .lobby { width: calc(100% - 24px); max-width: 620px; }
    .lobby-grid { grid-template-columns: minmax(0,1fr); gap: 16px; }
    .hero, .online .hero { height: 310px; min-height: 0; }
    .setup-panel { min-height: 0; }
    .hero-copy { padding: 20px; }
    .hero-footer { inset: auto 20px 16px; }
    .lobby-footer { margin-top: 16px; grid-template-columns: minmax(0, 1fr); gap: 0; }
    .lobby-footer .feature { padding: 8px 0; }
  }
  @media (max-width: 420px) {
    .setup-panel { padding: 18px 16px; }
    .hero, .online .hero { height: 260px; }
    .scene-dots { display: none; }
  }
</style>
