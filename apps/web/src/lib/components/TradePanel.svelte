<script lang="ts">
  import { untrack } from 'svelte';
  import { RESOURCES, canBackOffer, canOfferToActiveBot, canOpenTrade, emptyResources, resourceTotal, type AnyCards, type GameView, type Resource, type ResourceMap } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import TradeCards from './TradeCards.svelte';
  import { resourceFaces } from '$lib/sprites/resourceFaces';
  import { anyCardLabel, resourceLabels } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';

  let { view, error, onMaritimeTrade, onOfferTrade }: {
    view: GameView;
    error: string | null;
    onMaritimeTrade: (give: Resource, receive: Resource) => void;
    onOfferTrade: (offer: ResourceMap, request: ResourceMap, any?: AnyCards) => void;
  } = $props();

  let tab = $state<'players' | 'bank'>('players');
  let offer = $state<ResourceMap>(emptyResources());
  let request = $state<ResourceMap>(emptyResources());
  /** Cards left open as "?": below zero to give, above zero to get. */
  let anyNet = $state(0);

  const ownOffers = $derived(view.trades.filter((trade) => trade.proposer === view.viewerId).length);
  const roomForOffer = $derived(!!view.viewerId && canOpenTrade(view, view.viewerId));
  const any = $derived<AnyCards | undefined>(anyNet === 0 ? undefined
    : { side: anyNet < 0 ? 'offer' : 'request', count: Math.abs(anyNet) });
  const hand = $derived(view.me?.resources ?? emptyResources());
  const canUseBank = $derived(view.phase.kind === 'turn' && view.turn.playerId === view.viewerId &&
    (view.turn.hasRolled || view.config.allowTradeBeforeRoll));
  const activeBot = $derived(canOfferToActiveBot(view, view.viewerId)
    ? view.players.find((player) => player.id === view.turn.playerId)
    : undefined);
  const canOffer = $derived((canUseBank || activeBot) && view.config.allowDomesticTrade && roomForOffer &&
    resourceTotal(offer) + Math.max(0, -anyNet) > 0 && resourceTotal(request) + Math.max(0, anyNet) > 0 &&
    canBackOffer(hand, offer, any));

  /** Cards in hand that no part of the draft has claimed yet. */
  const cardsLeft = $derived(resourceTotal(hand) - resourceTotal(offer) - Math.max(0, -anyNet));

  const activePorts = $derived(Object.values(view.board.ports).filter((port) =>
    port.vertices.some((vertex) => view.board.buildings[vertex]?.playerId === view.viewerId)));
  const ratios = $derived(Object.fromEntries(RESOURCES.map((resource) => [resource,
    activePorts.some((port) => port.ratio === 2 && port.resource === resource) ? 2
      : activePorts.some((port) => port.ratio === 3) ? 3 : 4])) as Record<Resource, number>);
  // Open the bank on an exchange the hand can already pay for, when there is one.
  let give = $state<Resource>(untrack(() => RESOURCES.find((resource) => hand[resource] >= ratios[resource]) ?? 'wood'));
  let receive = $state<Resource>(untrack(() => give === 'wheat' ? 'ore' : 'wheat'));
  const bankRatio = $derived(ratios[give]);
  const canExchange = $derived(canUseBank && give !== receive && hand[give] >= bankRatio &&
    (view.bank?.[receive] ?? 1) > 0 &&
    (!view.turn.hasRolled || view.legal.commands.some((command) =>
      command.type === 'maritimeTrade' && command.give === give && command.receive === receive)));

  const bankHint = $derived(!canUseBank ? null
    : give === receive ? 'Choose two different resources.'
    : hand[give] < bankRatio ? `You need ${bankRatio} ${resourceLabels[give]} and hold ${hand[give]}.`
    : view.bank?.[receive] === 0 ? `The bank is out of ${resourceLabels[receive]}.`
    : null);

  const canPropose = $derived(tab === 'bank' || view.config.allowDomesticTrade);
  /** The deal on screen, in the same shape for settlers and the bank. */
  const deal = $derived(tab === 'players' ? { give: offer, get: request } : {
    give: { ...emptyResources(), [give]: bankRatio },
    get: { ...emptyResources(), [receive]: 1 },
  });

  /** A resource sits on one side of a deal, so stepping one way first undoes the other. */
  function step(resource: Resource, direction: 'give' | 'get') {
    const [target, opposite] = direction === 'give' ? [offer, request] : [request, offer];
    if (opposite[resource] > 0) opposite[resource] -= 1;
    else if (target[resource] < (direction === 'give' ? Math.min(hand[resource], offer[resource] + cardsLeft) : 99)) target[resource] += 1;
  }

  function submit() {
    onOfferTrade({ ...offer }, { ...request }, any);
    anyNet = 0;
    offer = emptyResources();
    request = emptyResources();
  }
</script>

{#snippet side(label: string, resources: ResourceMap, open: number)}
  <div class="side">
    <span>{label}</span>
    <div class="cards">
      {#if resourceTotal(resources) + open > 0}<TradeCards {resources} any={open} scale={1.6} />
      {:else}<span class="nothing">Nothing yet</span>{/if}
    </div>
  </div>
{/snippet}

{#if error}<p class="trade-error" role="alert">{error}</p>{/if}

<div class="tabs segmented" role="group" aria-label="Trading partners">
  <PixelButton icon="monopoly" aria-pressed={tab === 'players'} onclick={() => tab = 'players'}>Settlers</PixelButton>
  <PixelButton icon="ship" aria-pressed={tab === 'bank'} onclick={() => tab = 'bank'}>Bank &amp; ports</PixelButton>
</div>

{#if tab === 'players' && activeBot}
  <p class="muted trade-note">Offer a trade to {activeBot.name} before their turn ends.</p>
{:else if !canUseBank}
  <p class="muted trade-note">{tab === 'players' && view.config.allowOffersToActiveBot
    ? 'Trading opens after you or the active bot rolls.'
    : 'Trading opens on your turn after you roll.'}</p>
{/if}

{#if canPropose}
  <div class="heads" aria-hidden="true"><span>Give</span><span>Get</span></div>
  <ul class="rows" aria-label="Resources">
    {#each RESOURCES as resource (resource)}
      {@const name = resourceLabels[resource]}
      {@const net = deal.get[resource] - deal.give[resource]}
      <li data-resource={resource}>
        <img src={resourceFaces[resource]} alt="" draggable="false" />
        <div class="about">
          <b>{name}</b>
          <small>{hand[resource]} in hand{#if tab === 'bank' && view.bank}<span class="comma">,{' '}</span><span class="stock">{view.bank[resource]} in bank</span>{/if}</small>
        </div>
        {#if tab === 'bank'}
          <span class="rate" class:port={ratios[resource] < 4}
            title={ratios[resource] < 4 ? 'Your port rate' : 'Standard bank rate'}>{ratios[resource]}:1</span>
        {/if}
        <div class="stepper">
          {#if tab === 'players'}
            <button type="button" aria-label={request[resource] ? `Ask for one less ${name}` : `Give ${name}`}
              disabled={!request[resource] && (offer[resource] >= hand[resource] || cardsLeft < 1)} onclick={() => step(resource, 'give')}>−</button>
          {:else}
            <button type="button" aria-label={`Give ${name}`} aria-pressed={give === resource}
              onclick={() => give = resource}>−</button>
          {/if}
          <span class="net" class:giving={net < 0} class:getting={net > 0}>{net > 0 ? `+${net}` : net < 0 ? `−${-net}` : 0}</span>
          {#if tab === 'players'}
            <button type="button" aria-label={offer[resource] ? `Give one less ${name}` : `Get ${name}`}
              disabled={!offer[resource] && request[resource] >= 99} onclick={() => step(resource, 'get')}>+</button>
          {:else}
            <button type="button" aria-label={`Get ${name}`} aria-pressed={receive === resource}
              onclick={() => receive = resource}>+</button>
          {/if}
        </div>
      </li>
    {/each}
    {#if tab === 'players' && view.config.anyCardTrades}
      <li data-resource="any">
        <span class="any-face"><PixelSprite name="anyCardFace" /></span>
        <div class="about"><b>{anyCardLabel}</b><small>They pick it</small></div>
        <div class="stepper">
          <button type="button" aria-label={anyNet > 0 ? 'Ask for one less of any card' : 'Give any card'}
            disabled={anyNet <= 0 && cardsLeft < 1} onclick={() => anyNet -= 1}>−</button>
          <span class="net" class:giving={anyNet < 0} class:getting={anyNet > 0}>{anyNet > 0 ? `+${anyNet}` : anyNet < 0 ? `−${-anyNet}` : 0}</span>
          <button type="button" aria-label={anyNet < 0 ? 'Give one less of any card' : 'Get any card'}
            disabled={anyNet >= 99} onclick={() => anyNet += 1}>+</button>
        </div>
      </li>
    {/if}
  </ul>

  <div class="deal">
    <div class="sides">
      {@render side('You give', deal.give, tab === 'players' ? Math.max(0, -anyNet) : 0)}
      {@render side('You get', deal.get, tab === 'players' ? Math.max(0, anyNet) : 0)}
    </div>
    {#if tab === 'players'}
      {#if !roomForOffer}
        <p class="muted">{ownOffers ? `You have ${ownOffers} open ${ownOffers === 1 ? 'offer' : 'offers'}. Cancel one to make another.` : 'Another offer is still open.'}</p>
      {:else if ownOffers}
        <p class="muted">{ownOffers} of {view.config.maxOpenTrades} offers open. The same cards can back several offers.</p>
      {/if}
      {#if anyNet && roomForOffer}
        <p class="muted">{anyNet < 0 ? 'Each settler names the card they want from you.' : 'Each settler names the card they would give.'} You confirm it before anything moves.</p>
      {/if}
      <PixelButton primary disabled={!canOffer} onclick={submit}>Offer trade</PixelButton>
    {:else}
      {#if bankHint}<p class="muted">{bankHint}</p>{/if}
      <PixelButton primary disabled={!canExchange} onclick={() => onMaritimeTrade(give, receive)}>
        Trade {bankRatio} {resourceLabels[give]} for 1 {resourceLabels[receive]}
      </PixelButton>
    {/if}
  </div>
{:else}
  <p class="muted trade-note">This table trades through the bank and ports.</p>
{/if}

<style>
  .tabs :global(.btn) { min-height: 40px; }
  .trade-note { margin: 12px 0 0; font-size: var(--small); }
  .trade-error { color: var(--danger); margin-bottom: 10px; }

  /* Column heads sit over the two step buttons: 44px button, 40px number, 44px button. */
  .heads { display: grid; grid-template-columns: 44px 44px; justify-content: end; gap: 40px; margin-top: 14px; }
  .heads span { color: var(--muted); font-size: var(--small); font-weight: 700; text-align: center; white-space: nowrap; }
  .rows li { display: flex; align-items: center; gap: 12px; padding: 7px 0; }
  .rows li + li { border-top: 1px solid var(--line-soft); }
  .rows img { flex: none; width: 48px; height: 38px; object-fit: cover; image-rendering: pixelated; border: 2px solid var(--px-ink); }
  .any-face { flex: none; width: 48px; height: 38px; overflow: hidden; border: 2px solid var(--px-ink); }
  .any-face :global(svg) { display: block; width: 100%; height: 100%; }
  .about { display: grid; gap: 1px; flex: 1; min-width: 0; }
  .about b { font-size: var(--body); font-weight: 750; line-height: 1.25; }
  .about small { color: var(--muted); font-size: var(--small); line-height: 1.25; }
  .rate { flex: none; color: var(--muted); font: 700 var(--small)/1 var(--font-label); }
  .rate.port { padding: 4px 5px; color: var(--px-ink); background: var(--px-gold); }

  .stepper { display: flex; align-items: center; flex: none; }
  .stepper button {
    width: 44px; height: 38px; padding: 0 0 2px; color: var(--text); background: var(--panel-3);
    border: 2px solid var(--px-ink); box-shadow: inset 0 2px 0 #ffffff1c, inset 0 -3px 0 #0000004d;
    font: 800 1.125rem/1 var(--font-label);
  }
  .stepper button:hover:not(:disabled) { filter: brightness(1.18); }
  .stepper button:active:not(:disabled) { transform: translateY(1px); }
  .stepper button[aria-pressed='true'] { color: var(--px-ink); background: var(--px-gold); box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 -3px 0 var(--px-amber); }
  .stepper button:disabled { opacity: .35; }
  .net { width: 40px; text-align: center; color: var(--faint); font: 800 var(--body)/1 var(--font-label); font-variant-numeric: tabular-nums; }
  .net.giving { color: var(--px-coral); }
  .net.getting { color: var(--px-lime); }

  .deal { position: sticky; bottom: 0; z-index: 1; display: grid; gap: 10px; padding: 12px 0 6px; background: var(--panel); border-top: 2px solid var(--line-soft); }
  .deal :global(.btn) { min-height: 46px; font-size: var(--body); }
  .deal p { font-size: var(--small); text-align: center; }
  .sides { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .side { display: grid; align-content: start; gap: 4px; min-width: 0; }
  .side > span { color: var(--muted); font-size: var(--small); }
  .side .cards { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 26px; }
  .side .cards > :global(.card) { font-size: var(--body); }
  .side .nothing { color: var(--faint); font-size: var(--small); }

  @media (max-width: 430px) {
    /* The rate moves under the picture so names and counts keep their width. */
    .rows li { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 4px 9px; }
    .rows img, .any-face { width: 40px; height: 34px; }
    .about, .stepper { grid-row: 1 / span 2; }
    .about { grid-column: 2; }
    .stepper { grid-column: 3; }
    .rate { grid-area: 2 / 1; justify-self: center; }
    .rows li:not(:has(.rate)) :is(.about, .stepper) { grid-row: 1; }
    .comma { display: none; }
    .stock { display: block; }
  }
  @media (max-width: 350px) {
    .heads { grid-template-columns: 38px 38px; gap: 32px; }
    .stepper button { width: 38px; }
    .net { width: 32px; }
  }
</style>
