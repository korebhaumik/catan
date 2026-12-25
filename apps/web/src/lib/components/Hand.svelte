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
  const playable = $derived(view.me?.devCards.some((card) => card.playable) ?? false);
</script>

{#if view.me}
  <section class="hand" aria-label="Your hand">
    <h2 class="sr-only">Your hand</h2>
    <div class="fan">
      {#each RESOURCES as resource, i (resource)}
        {@const shown = Math.max(0, view.me.resources[resource] - incoming(resource))}
        <div class="card-holder" class:empty={shown === 0} data-anchor={`hand:${resource}`}
          style:--tilt={`${(i - 2) * 1.6}deg`} style:--drop={`${Math.abs(i - 2) * 2.5}px`}>
          <ResourceCard {resource} count={view.me.resources[resource]} {shown} />
          <Delta value={shown} />
        </div>
      {/each}
    </div>
    <button type="button" class="dev-stack" class:playable onclick={() => devOpen = true} data-anchor="dev-hand">
      <span class="dev-pile" aria-hidden="true">
        {#each heldDevCards.slice(0, 3) as card, i (card.id)}
          <span class="dev-face" style:--i={i}><PixelSprite name={devCards[card.type].art} scale={2} /></span>
        {:else}<span class="dev-face blank"><PixelSprite name="devBack" scale={2} /></span>{/each}
      </span>
      <span class="dev-label">Dev cards</span>
      <span class="dev-count">{heldDevCards.length}</span>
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
  .hand { display: flex; align-items: flex-end; gap: 14px; }
  .fan { display: flex; gap: 7px; }
  .card-holder { position: relative; transform: translateY(var(--drop)) rotate(var(--tilt)); transition: transform var(--dur-1) var(--step-2); }
  .card-holder:hover { transform: translateY(-6px); z-index: 1; }
  .card-holder.empty :global(.card-sky) { filter: saturate(.35) brightness(.72); }
  /* A card drops into place under its "+1". */
  .card-holder:has(:global(.gain)) :global(.resource-card) { animation: catch 320ms steps(5, end); }
  .card-holder:has(:global(.loss)) :global(.resource-card) { animation: pixel-shake 240ms steps(4, end); }
  @keyframes catch { 0% { transform: translateY(0); } 35% { transform: translateY(7px); filter: brightness(1.5); } 70% { transform: translateY(-5px); } }
  .fan :global(.resource-card) { width: 74px; height: 100px; grid-template-rows: 70px auto; }
  /* The tall window shows the whole illustration; the card continues its colour bands above and below. */
  .fan :global(.card-art) { object-fit: contain; }
  .fan :global(.card-count) { top: -9px; right: -6px; bottom: auto; min-width: 26px; padding: 3px 4px; font-size: 15px; }
  .dev-stack {
    position: relative; display: grid; grid-template-rows: 70px auto; width: 74px; height: 100px; padding: 4px; color: var(--px-ivory);
    background: var(--panel-3); border: 2px solid var(--px-ink); box-shadow: inset 2px 2px #ffffff24, inset -2px -2px #00000040, 2px 4px var(--px-ink);
    transition: transform var(--dur-1) var(--step-2);
  }
  .dev-stack:hover { transform: translateY(-6px); }
  .dev-pile { position: relative; display: grid; place-items: center; background: var(--surface-sunk); border: 2px solid var(--px-ink); overflow: hidden; }
  .dev-face { grid-area: 1 / 1; translate: calc(var(--i, 0) * 7px - 5px) calc(var(--i, 0) * -5px + 4px); }
  .dev-face.blank { translate: 0; opacity: .45; }
  .dev-label { align-self: center; font: 800 9px/1 var(--font-label); letter-spacing: .02em; text-transform: uppercase; white-space: nowrap; }
  .dev-count { position: absolute; right: -6px; top: -9px; min-width: 26px; padding: 3px 4px; color: var(--px-gold); background: var(--px-ink); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--px-amber); font: 850 15px/1.1 var(--font-label); }
  .dev-stack.playable { box-shadow: inset 0 0 0 2px var(--px-gold), 2px 4px var(--px-ink); }
  .dev-stack.playable .dev-face { animation: pixel-bob 1.6s steps(2, end) infinite; }
  .dev-tray { display: grid; grid-template-columns: repeat(auto-fit, minmax(126px, 1fr)); gap: 14px; }
  .dev-card { display: flex; flex-direction: column; align-items: center; padding: 10px; text-align: center; }
  .dev-card :global(.btn) { width: 100%; }
  .dev-card h3 { font-weight: 850; padding-top: 4px; }
  .dev-card p { font-size: var(--small); margin: 4px 0 8px; flex: 1; }
  @media (max-width: 670px) {
    .hand { gap: 7px; }
    .fan { flex: 5; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; min-width: 0; }
    .card-holder, .card-holder:hover { transform: none; }
    .fan :global(.resource-card) { width: 100%; height: 72px; grid-template-rows: 46px auto; }
    .fan :global(.card-art) { object-fit: cover; }
    .fan :global(.card-label) { overflow: hidden; text-align: center; white-space: nowrap; letter-spacing: 0; font-size: 8px; }
    .fan :global(.card-count), .dev-count { top: -7px; right: -4px; min-width: 20px; padding: 2px 3px; font-size: 12px; }
    .dev-stack { flex: 1; min-width: 0; height: 72px; padding: 3px; grid-template-rows: 46px auto; }
    .dev-label { font-size: 8px; letter-spacing: 0; overflow: hidden; }
  }
  /* Landscape phones: every pixel of height belongs to the map. */
  @media (max-height: 520px) {
    .fan :global(.resource-card), .dev-stack { width: 52px; height: 62px; grid-template-rows: 38px auto; padding: 3px; }
    .fan :global(.card-art) { object-fit: cover; }
    .fan :global(.card-label), .dev-label { overflow: hidden; font-size: 7px; letter-spacing: 0; }
  }
</style>
