<script lang="ts">
  import { RESOURCES, canOfferToActiveBot, emptyResources, hasResources, type GameView, type Resource, type ResourceMap } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import ResourceCard from './ResourceCard.svelte';

  let { view, error, onMaritimeTrade, onOfferTrade }: {
    view: GameView;
    error: string | null;
    onMaritimeTrade: (give: Resource, receive: Resource) => void;
    onOfferTrade: (offer: ResourceMap, request: ResourceMap) => void;
  } = $props();

  let tab = $state<'players' | 'bank'>('players');
  let give = $state<Resource>('wood');
  let receive = $state<Resource>('wheat');
  let offer = $state<ResourceMap>(emptyResources());
  let request = $state<ResourceMap>(emptyResources());

  const trade = $derived(view.trade);
  const hand = $derived(view.me?.resources ?? emptyResources());
  const canUseBank = $derived(view.phase.kind === 'turn' && view.turn.playerId === view.viewerId &&
    (view.turn.hasRolled || view.config.allowTradeBeforeRoll));
  const activeBot = $derived(canOfferToActiveBot(view, view.viewerId)
    ? view.players.find((player) => player.id === view.turn.playerId)
    : undefined);
  const canOffer = $derived((canUseBank || activeBot) && view.config.allowDomesticTrade && !trade &&
    RESOURCES.some((resource) => offer[resource] > 0) && RESOURCES.some((resource) => request[resource] > 0) &&
    hasResources(hand, offer));

  const activePorts = $derived(Object.values(view.board.ports).filter((port) =>
    port.vertices.some((vertex) => view.board.buildings[vertex]?.playerId === view.viewerId)));
  const bankRatio = $derived(activePorts.some((port) => port.ratio === 2 && port.resource === give) ? 2
    : activePorts.some((port) => port.ratio === 3) ? 3 : 4);
  const canExchange = $derived(canUseBank && !trade && give !== receive && hand[give] >= bankRatio &&
    (view.bank?.[receive] ?? 1) > 0 &&
    (!view.turn.hasRolled || view.legal.commands.some((command) =>
      command.type === 'maritimeTrade' && command.give === give && command.receive === receive)));

  function adjust(side: 'offer' | 'request', resource: Resource, delta: number) {
    const selected = side === 'offer' ? offer : request;
    const opposite = side === 'offer' ? request : offer;
    const count = selected[resource] + delta;
    if (count < 0) return;
    if (delta > 0 && (opposite[resource] > 0 || count > (side === 'offer' ? hand[resource] : 99))) return;
    selected[resource] = count;
  }

  function submit() {
    onOfferTrade({ ...offer }, { ...request });
    offer = emptyResources();
    request = emptyResources();
  }
</script>

{#snippet picker(side: 'offer' | 'request', selected: ResourceMap, opposite: ResourceMap)}
  <div class="terms">
    {#each RESOURCES as resource (resource)}
      <div class="stack">
        <ResourceCard {resource} count={selected[resource]} selected={selected[resource] > 0}
          disabled={opposite[resource] > 0 || selected[resource] >= (side === 'offer' ? hand[resource] : 99)}
          onclick={() => adjust(side, resource, 1)} />
        <PixelButton aria-label={`Remove ${resourceLabels[resource]} from ${side}`}
          disabled={!selected[resource]} onclick={() => adjust(side, resource, -1)}>−</PixelButton>
        {#if side === 'offer'}<small>{hand[resource]} held</small>{/if}
        {#if opposite[resource]}<small>Other side</small>{/if}
      </div>
    {/each}
  </div>
{/snippet}

{#if error}<p class="trade-error" role="alert">{error}</p>{/if}

<div class="tabs segmented" aria-label="Trading partners">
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
{#if tab === 'players'}
  {#if view.config.allowDomesticTrade}
    <p class="muted trade-note">Select a card to add one. Use the minus button to remove it.</p>
    <h3 class="pixel-label">You ask for</h3>
    {@render picker('request', request, offer)}
    <h3 class="pixel-label">You give</h3>
    {@render picker('offer', offer, request)}
    <div class="trade-actions"><PixelButton primary disabled={!canOffer} onclick={submit}>Offer trade</PixelButton></div>
  {:else}
    <p class="muted trade-note">This table trades through the bank and ports.</p>
  {/if}
{:else}
  {#if activePorts.length}
    <p class="trade-note">Active ports:
      {activePorts.map((port) => `${port.ratio}:1 ${port.resource ? resourceLabels[port.resource] : 'any resource'}`).join(' · ')}
    </p>
  {/if}
  <h3 class="pixel-label">You ask for</h3>
  {#if view.bank}<p class="muted trade-note">Counts show how many cards are left in the bank.</p>{/if}
  <div class="terms">
    {#each RESOURCES as resource (resource)}
      <ResourceCard {resource} count={view.bank?.[resource]} selected={receive === resource} onclick={() => receive = resource} />
    {/each}
  </div>
  <h3 class="pixel-label">You give · {bankRatio}:1 rate</h3>
  <div class="terms">
    {#each RESOURCES as resource (resource)}
      <ResourceCard {resource} count={hand[resource]} selected={give === resource} onclick={() => give = resource} />
    {/each}
  </div>
  <div class="trade-actions"><PixelButton primary disabled={!canExchange} onclick={() => onMaritimeTrade(give, receive)}>
    Trade {bankRatio} {resourceLabels[give]} for 1 {resourceLabels[receive]}
  </PixelButton></div>
{/if}

<style>
  .tabs, .trade-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .tabs { margin-bottom: 4px; }
  .tabs :global(.btn) { min-height: 38px; }
  .trade-note { margin: 10px 0; font-size: var(--small); }
  .trade-error { color: var(--danger); margin-bottom: 10px; }
  h3 { margin: 14px 0 8px; font-weight: 850; }
  .terms { display: grid; grid-template-columns: repeat(5, minmax(0, 66px)); gap: 8px; margin-bottom: 10px; }
  .terms :global(.resource-card) { width: 100%; }
  .stack { display: grid; justify-items: center; gap: 5px; min-width: 0; }
  .stack small { color: var(--muted); font: 600 9.5px var(--font-label); }
  .stack :global(.btn) { min-height: 30px; width: 100%; }
  .trade-actions { margin-top: 14px; padding-top: 14px; border-top: 2px solid var(--line-soft); }
  .trade-actions :global(.btn) { flex: 1; min-height: 44px; }
  @media (max-width: 560px) {
    .terms { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .terms :global(.resource-card.resource-card) { width: 100%; }
  }
  @media (max-width: 430px) {
    .terms { gap: 5px; }
    .terms :global(.card-label) { letter-spacing: 0; font-size: 7px; }
  }
</style>
