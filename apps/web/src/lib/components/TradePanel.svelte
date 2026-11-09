<script lang="ts">
  import { RESOURCES, canOfferToActiveBot, emptyResources, hasResources, isTradeResponder, type GameView, type Resource, type ResourceMap } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import ResourceCard from './ResourceCard.svelte';

  let { view, error, onMaritimeTrade, onOfferTrade, onRespondTrade, onCancelTrade }: {
    view: GameView;
    error: string | null;
    onMaritimeTrade: (give: Resource, receive: Resource) => void;
    onOfferTrade: (offer: ResourceMap, request: ResourceMap) => void;
    onRespondTrade: (offerId: string, accept: boolean) => void;
    onCancelTrade: (offerId: string) => void;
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
  const canAccept = $derived(view.legal.commands.some((command) => command.type === 'respondTrade' && command.accept));

  const bankRatio = $derived.by(() => {
    let ratio = 4;
    for (const port of Object.values(view.board.ports)) {
      if (!port.vertices.some((vertex) => view.board.buildings[vertex]?.playerId === view.viewerId)) continue;
      if (port.ratio === 2 && port.resource === give) return 2;
      if (port.ratio === 3) ratio = 3;
    }
    return ratio;
  });
  const canExchange = $derived(canUseBank && !trade && give !== receive && hand[give] >= bankRatio &&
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

{#snippet terms(map: ResourceMap)}
  <div class="terms">
    {#each RESOURCES.filter((resource) => map[resource]) as resource (resource)}
      <ResourceCard {resource} count={map[resource]} />
    {/each}
  </div>
{/snippet}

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

{#if trade}
  {@const proposer = view.players.find((player) => player.id === trade.proposer)}
  <div class="deal">
    <h3>{proposer?.name ?? 'A settler'}’s offer</h3>
    <div class="deal-terms">
      <div><h4 class="pixel-label">Gives</h4>{@render terms(trade.offer)}</div>
      <div><h4 class="pixel-label">Wants</h4>{@render terms(trade.request)}</div>
    </div>
    <ul class="responses">
      {#each view.players.filter((player) => isTradeResponder(view, player.id)) as player (player.id)}
        <li>{player.name}<span class="chip">{trade.responses[player.id] ?? 'Waiting'}</span></li>
      {/each}
    </ul>
    <div class="trade-actions">
      {#if trade.proposer === view.viewerId}
        <PixelButton onclick={() => onCancelTrade(trade.id)}>Cancel offer</PixelButton>
      {:else}
        <PixelButton primary disabled={!canAccept} onclick={() => onRespondTrade(trade.id, true)}>Accept</PixelButton>
        <PixelButton disabled={!view.legal.canRespondToTrade || trade.responses[view.viewerId ?? ''] === 'declined'}
          onclick={() => onRespondTrade(trade.id, false)}>Decline</PixelButton>
      {/if}
    </div>
  </div>
{:else}
  <div class="tabs" aria-label="Trading partners">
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
    <h3 class="pixel-label">You give · {bankRatio}:1 rate</h3>
    <div class="terms">
      {#each RESOURCES as resource (resource)}
        <ResourceCard {resource} count={hand[resource]} selected={give === resource} onclick={() => give = resource} />
      {/each}
    </div>
    <h3 class="pixel-label">You receive</h3>
    <div class="terms">
      {#each RESOURCES as resource (resource)}
        <ResourceCard {resource} selected={receive === resource} onclick={() => receive = resource} />
      {/each}
    </div>
    <div class="trade-actions"><PixelButton primary disabled={!canExchange} onclick={() => onMaritimeTrade(give, receive)}>
      Trade {bankRatio} {resourceLabels[give]} for 1 {resourceLabels[receive]}
    </PixelButton></div>
  {/if}
{/if}

<style>
  .tabs, .trade-actions, .terms { display: flex; gap: 8px; flex-wrap: wrap; }
  .tabs { padding-bottom: 12px; border-bottom: 2px solid var(--line); }
  .trade-note { margin: 10px 0; }
  .trade-error { color: var(--danger); margin-bottom: 10px; }
  h3, h4 { margin: 12px 0 8px; font-weight: 850; }
  .terms { margin-bottom: 10px; }
  .stack { display: grid; justify-items: center; gap: 5px; }
  .stack small { color: var(--muted); font: 600 9px var(--font-label); }
  .stack :global(.btn) { min-height: 30px; width: 100%; }
  .trade-actions { margin-top: 12px; }
  .deal-terms { display: flex; flex-wrap: wrap; gap: 20px; }
  .responses { display: grid; gap: 4px; margin-top: 12px; }
  .responses li { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; background: var(--panel-2); }
  @media (max-width: 430px) {
    .terms { gap: 5px; }
    .terms :global(.resource-card) { width: 43px; }
    .terms :global(.card-label) { letter-spacing: 0; font-size: 7px; }
  }
</style>
