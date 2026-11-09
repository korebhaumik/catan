<script lang="ts">
  import { RESOURCES, type DevCardInstance, type GameView, type Resource } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { devCards } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import ResourceCard from './ResourceCard.svelte';

  let { view, onPlay, gains, forced }: {
    view: GameView;
    forced: boolean;
    onPlay: (card: DevCardInstance) => void;
    gains: Partial<Record<Resource, number>>;
  } = $props();

  let devOpen = $state(false);
  $effect(() => { if (forced) devOpen = false; });
  const player = $derived(view.players.find((item) => item.id === view.viewerId));
</script>

{#if view.me && player}
  <section class="hand panel frame-corners" aria-label="Your hand">
    <div class="hand-stack">
      <div class="hand-title">
        <h2 class="pixel-section-title"><PixelWord text="YOUR HAND" /><span class="sr-only">Your hand</span></h2>
        <span class="muted">{player.resourceCount} resources</span>
      </div>
      <div class="fan">
        {#each RESOURCES as resource, i (resource)}
          <div class="card-holder" style:--tilt={`${(i - 2) * 3}deg`} style:--drop={`${Math.abs(i - 2) * 3}px`}>
            <ResourceCard {resource} count={view.me.resources[resource]} />
            {#if gains[resource]}<span class="gain">+{gains[resource]}</span>{/if}
          </div>
        {/each}
      </div>
    </div>
    <div class="inventory">
      <div class="score"><PixelSprite name="crown" scale={1.3} /><strong>{view.me.totalVictoryPoints} / {view.config.victoryPoints}</strong> <span>VP</span></div>
      <div class="pieces" aria-label="Pieces remaining" style={pieceStyle(player.color)}>
        <span title="Roads remaining"><PixelSprite name="road" scale={1.2} label="Roads remaining" />{player.roadsLeft}</span>
        <span title="Settlements remaining"><PixelSprite name="settlement" scale={1.2} label="Settlements remaining" />{player.settlementsLeft}</span>
        <span title="Cities remaining"><PixelSprite name="city" scale={1.2} label="Cities remaining" />{player.citiesLeft}</span>
      </div>
      <PixelButton icon="back" onclick={() => devOpen = true}>Dev cards <span class="dev-count">{view.me.devCards.length}</span></PixelButton>
    </div>
  </section>

  {#if devOpen && !forced}
    <PixelModal title="Development cards" eyebrow="Your hand" icon="back" wide onClose={() => devOpen = false}>
      {#if view.me.devCards.length === 0}
        <p class="muted">Your development tray is empty. Buy a card when you have wool, grain, and ore.</p>
      {:else}
        <div class="dev-tray">
          {#each view.me.devCards as card (card.id)}
            {@const info = devCards[card.type]}
            <article class="panel parchment dev-card">
              <div class="dev-art" data-dev={card.type}><PixelSprite name={info.art} scale={3.5} /></div>
              <h3>{info.name}</h3>
              <p>{info.description}</p>
              {#if card.type !== 'victoryPoint'}
                <PixelButton disabled={!card.playable} onclick={() => { devOpen = false; onPlay(card); }}>
                  {card.playable ? 'Play' : 'Unavailable'}
                </PixelButton>
              {/if}
            </article>
          {/each}
        </div>
      {/if}
    </PixelModal>
  {/if}
{/if}

<style>
  .hand { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 12px 16px 16px; }
  .hand-title { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  .hand-title span { font: 650 10px var(--font-label); }
  .fan { display: flex; gap: 5px; padding: 0 3px 5px; }
  .card-holder { transform: translateY(var(--drop)) rotate(var(--tilt)); position: relative; }
  .card-holder:hover { transform: translateY(-3px); z-index: 1; }
  .gain { position: absolute; top: 5px; right: 0; padding: 2px 4px; background: var(--px-ink); color: var(--px-gold); font: 850 14px var(--font-label); animation: up .85s steps(7, end) both; }
  @keyframes up { to { transform: translateY(-24px); opacity: 0; } }
  .inventory { display: grid; gap: 6px; min-width: 135px; }
  .score, .pieces, .pieces span { display: flex; align-items: center; gap: 6px; }
  .score { color: var(--px-gold); font-family: var(--font-label); }
  .score strong { font-size: 1.05em; }
  .score span, .pieces { color: var(--muted); font: 700 11px var(--font-label); }
  .pieces { justify-content: space-between; }
  .dev-count { color: var(--px-gold); }
  .dev-tray { display: grid; grid-template-columns: repeat(auto-fit, minmax(126px, 1fr)); gap: 14px; }
  .dev-card { display: flex; flex-direction: column; align-items: center; padding: 8px; text-align: center; }
  .dev-art { display: grid; place-items: center; width: 100%; height: 76px; border: 2px solid var(--px-bark); background: var(--px-slate); }
  .dev-art[data-dev='roadBuilding'] { background: var(--px-tan); }
  .dev-art[data-dev='yearOfPlenty'] { background: var(--px-forest); }
  .dev-art[data-dev='monopoly'] { background: var(--px-violet); }
  .dev-art[data-dev='victoryPoint'] { background: var(--px-red); }
  .dev-card h3 { font-weight: 850; padding-top: 4px; }
  .dev-card p { font-size: var(--small); margin: 4px 0 8px; flex: 1; }
  :global([data-motion='reduced']) .gain { display: none; }
  @media (prefers-reduced-motion: reduce) { .gain { display: none; } }
  @media (max-width: 560px) {
    .hand { flex-direction: column; align-items: stretch; gap: 9px; padding: 12px; }
    .fan { justify-content: center; }
    .inventory { display: flex; flex-wrap: wrap; justify-content: space-between; }
  }
  @media (max-width: 359px) {
    .fan { gap: 3px; }
    .fan :global(.resource-card) { width: 46px; }
  }
</style>
