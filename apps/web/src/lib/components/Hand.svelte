<script lang="ts">
  import { RESOURCES, type DevCardInstance, type GameView, type Resource } from '@catan/game-engine';
  import Delta from '$lib/effects/Delta.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { devCards } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import ResourceCard from './ResourceCard.svelte';
  import DevelopmentArt from './DevelopmentArt.svelte';

  let { view, onPlay, incoming, incomingDevCards = 0, forced }: {
    view: GameView;
    forced: boolean;
    onPlay: (card: DevCardInstance) => void;
    /** Cards already owned that are still flying to the hand. */
    incoming: (resource: Resource) => number;
    incomingDevCards?: number;
  } = $props();

  let devOpen = $state(false);
  $effect(() => { if (forced) devOpen = false; });
  // Keep a drawn card secret until it has landed and turned over.
  const heldDevCards = $derived(view.me?.devCards.slice(0, view.me.devCards.length - incomingDevCards) ?? []);
  /** The card on top of the pile: one that can be played now, when there is one. */
  const topDevCard = $derived(heldDevCards.find((card) => card.playable) ?? heldDevCards.at(-1));
  const playable = $derived(view.me?.devCards.some((card) => card.playable) ?? false);
</script>

{#if view.me}
  <section class="hand" aria-label="Your hand">
    <h2 class="sr-only">Your hand</h2>
    <div class="fan">
      {#each RESOURCES as resource (resource)}
        {@const shown = Math.max(0, view.me.resources[resource] - incoming(resource))}
        <div class="card-holder" class:empty={shown === 0} data-anchor={`hand:${resource}`}>
          <ResourceCard {resource} count={view.me.resources[resource]} {shown} />
          <Delta value={shown} />
        </div>
      {/each}
    </div>
    <button type="button" class="card-holder dev-stack" class:playable class:empty={heldDevCards.length === 0}
      aria-label={`Dev cards: ${heldDevCards.length}`} onclick={() => devOpen = true} data-anchor="dev-hand">
      <span class="dev-card-face">
        <span class="dev-window" aria-hidden="true">
          {#if topDevCard}<DevelopmentArt type={topDevCard.type} />{:else}<span class="dev-back"><PixelSprite name="compass" scale={2} /></span>{/if}
        </span>
        <span class="dev-label">Dev</span>
        <span class="dev-count">{heldDevCards.length}</span>
      </span>
      <Delta value={heldDevCards.length} />
    </button>
  </section>

  {#if devOpen && !forced}
    <PixelModal title="Development cards" eyebrow="Your hand" icon="devBack" wide onClose={() => devOpen = false}>
      {#if view.me.devCards.length === 0}
        <p class="muted">Your development tray is empty. Buy a card when you have wool, grain, and ore.</p>
      {:else}
        <div class="dev-tray">
          {#each view.me.devCards as card (card.id)}
            {@const info = devCards[card.type]}
            <article class="panel parchment dev-card">
              <DevelopmentArt type={card.type} />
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
  .hand { --card-w: 80px; --card-h: 108px; --window: 70px; display: flex; align-items: flex-end; gap: 16px; }
  .fan { display: flex; gap: 6px; }
  .card-holder { position: relative; width: var(--card-w); height: var(--card-h); }
  .dev-stack { padding: 0; color: inherit; background: none; border: 0; text-align: left; transition: transform var(--dur-1) var(--step-2); }
  .dev-stack:hover { transform: translateY(-4px); }

  /* One plain card for everything held: the whole picture, then its name and how many. */
  .fan :global(.resource-card), .dev-card-face {
    position: relative; display: grid; grid-template: var(--window) minmax(0, 1fr) / minmax(0, 1fr) auto; align-items: center;
    width: 100%; height: 100%; padding: 4px; border: 2px solid var(--px-ink);
  }
  .fan :global(.resource-card), .dev-card-face { color: var(--px-bark); background: var(--px-paper); box-shadow: inset 0 2px var(--px-ivory), inset 0 -2px var(--px-tan), 0 4px var(--px-ink); }
  .fan :global(.resource-card:hover) { transform: none; }
  .fan :global(.card-sky), .dev-window { grid-column: 1 / -1; }
  .fan :global(.card-art) { object-fit: contain; }
  .fan :global(.card-label), .dev-label { padding-left: 2px; font: 700 11.5px/1 var(--font-body); letter-spacing: 0; text-transform: none; white-space: nowrap; }
  .fan :global(.card-count), .dev-count {
    position: static; min-width: 0; padding: 0 2px 0 0; color: inherit; background: none; border: 0;
    font: 850 19px/1 var(--font-body); font-variant-numeric: tabular-nums;
  }

  .dev-window { display: grid; height: 100%; min-height: 0; border: 2px solid var(--px-bark); overflow: hidden; }
  .dev-window :global(.dev-art) { height: 100%; border: 0; }
  .dev-window :global(.dev-art > :first-child) { width: 100%; height: 100%; object-fit: contain; }
  /* The back of the deck, until there is a card to show. */
  .dev-back {
    --back: color-mix(in srgb, var(--px-violet), var(--px-arcane) 60%);
    display: grid; place-items: center;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' shape-rendering='crispEdges'%3E%3Cpath fill='%23fff0cc' opacity='.24' d='M5 0h2v2H5zM3 2h2v2H3zM7 2h2v2H7zM1 4h2v2H1zM9 4h2v2H9zM3 6h2v2H3zM7 6h2v2H7zM5 8h2v2H5z'/%3E%3C/svg%3E") center, var(--back);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--back) 65%, var(--px-ink));
  }
  .dev-stack.playable .dev-card-face { box-shadow: 0 0 0 2px var(--px-gold), 0 6px var(--px-ink); }

  /* Nothing held: the whole card steps back, so the ones you have lead. */
  .empty :global(.resource-card), .empty .dev-card-face { filter: brightness(.55) saturate(.6); }

  /* A card drops into place under its "+1". */
  .card-holder:has(:global(.gain)) :global(.resource-card) { animation: catch 320ms steps(5, end); }
  .card-holder:has(:global(.loss)) :global(.resource-card) { animation: pixel-shake 240ms steps(4, end); }
  @keyframes catch { 0% { transform: translateY(0); } 35% { transform: translateY(7px); filter: brightness(1.5); } 70% { transform: translateY(-5px); } }

  .dev-tray { display: grid; grid-template-columns: repeat(auto-fit, minmax(126px, 1fr)); gap: 14px; }
  .dev-card { display: flex; flex-direction: column; align-items: center; padding: 10px; text-align: center; }
  .dev-card :global(.btn) { width: 100%; }
  .dev-card h3 { font-weight: 850; padding-top: 4px; }
  .dev-card p { font-size: var(--small); margin: 4px 0 8px; flex: 1; }
  @media (max-width: 670px) {
    .hand { --card-w: 100%; --card-h: 76px; --window: 40px; gap: 5px; }
    .fan { flex: 5; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; min-width: 0; }
    .dev-stack { flex: 1; min-width: 0; }
    /* Too narrow for one line: the number goes under the name. */
    .fan :global(.resource-card), .dev-card-face { grid-template: var(--window) 11px minmax(0, 1fr) / minmax(0, 1fr); padding: 3px; justify-items: center; }
    .fan :global(.card-sky), .dev-window { justify-self: stretch; }
    .fan :global(.card-art) { object-fit: cover; }
    .fan :global(.card-label), .dev-label { padding: 3px 0 0; font-size: 10px; }
    .fan :global(.card-count), .dev-count { padding: 0; font-size: 15px; }
  }
  @media (max-width: 360px) {
    .fan :global(.card-label), .dev-label { font-size: 8px; }
  }
  /* Landscape phones: every pixel of height belongs to the map. */
  @media (max-height: 520px) {
    .hand { --card-w: 54px; --card-h: 60px; --window: 34px; gap: 8px; }
    .fan { gap: 4px; }
    .fan :global(.resource-card), .dev-card-face { padding: 2px; }
    .fan :global(.card-art) { object-fit: cover; }
    .fan :global(.card-label), .dev-label { padding-left: 1px; font-size: 9px; }
    .fan :global(.card-count), .dev-count { padding-right: 1px; font-size: 13px; }
  }
</style>
