<script lang="ts">
  import { RESOURCES, isTradeResponder, type GameView, type ResourceMap, type TradeOffer } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  let { view, trade, onRespond, onConfirm, onCancel }: {
    view: GameView;
    trade: TradeOffer;
    onRespond: (offerId: string, accept: boolean) => void;
    onConfirm: (offerId: string, partnerId: string) => void;
    onCancel: (offerId: string) => void;
  } = $props();

  const ownOffer = $derived(view.viewerId === trade.proposer);
  const proposer = $derived(view.players.find((player) => player.id === trade.proposer));
  const responders = $derived(view.players.filter((player) => isTradeResponder(view, player.id)));
  const ownResponse = $derived(view.viewerId ? trade.responses[view.viewerId] : undefined);
  const canAccept = $derived(ownResponse !== 'accepted' && view.legal.commands.some((command) =>
    command.type === 'respondTrade' && command.offerId === trade.id && command.accept));
  // The proposer picks one of the settlers who accepted; only that choice moves cards.
  const partners = $derived(responders.filter((player) => view.legal.commands.some((command) =>
    command.type === 'confirmTrade' && command.offerId === trade.id && command.partnerId === player.id)));
  const accepted = $derived(responders.filter((player) => trade.responses[player.id] === 'accepted'));

  function status(playerId: string): { label: string; tone: 'waiting' | 'accepted' | 'declined' | 'unable' } {
    const response = trade.responses[playerId];
    if (response === 'declined') return { label: 'Declined', tone: 'declined' };
    if (response === 'accepted') {
      return ownOffer && !partners.some((player) => player.id === playerId)
        ? { label: 'Can’t afford', tone: 'unable' }
        : { label: 'Accepted', tone: 'accepted' };
    }
    return { label: 'Waiting', tone: 'waiting' };
  }
</script>

{#snippet terms(label: string, resources: ResourceMap)}
  <div class="terms">
    <span class="muted">{label}</span>
    <ul>
      {#each RESOURCES.filter((resource) => resources[resource] > 0) as resource (resource)}
        <li title={`${resources[resource]} ${resourceLabels[resource]}`}>
          <PixelSprite name={resource} scale={1.3} label={resourceLabels[resource]} />
          <b>{resources[resource]}</b>
        </li>
      {/each}
    </ul>
  </div>
{/snippet}

<header>
  <PixelSprite name="monopoly" scale={1.2} />
  <h2>{ownOffer ? 'Your trade offer' : `${proposer?.name ?? 'A settler'}’s trade offer`}</h2>
</header>
{@render terms('Gives', trade.offer)}
{@render terms('Wants', trade.request)}
<ul class="responses" aria-label="Trade responses" aria-live="polite">
  {#each responders as player (player.id)}
    {@const chip = status(player.id)}
    <li>
      <span>{player.name}</span>
      <span class={`chip ${chip.tone}`}>{chip.label}</span>
    </li>
  {/each}
</ul>
{#if ownOffer}
  {#if partners.length}
    <div class="choose" role="group" aria-label="Choose a trade partner">
      <p class="muted">{partners.length === 1 ? 'Confirm the trade:' : 'Choose who to trade with:'}</p>
      {#each partners as player (player.id)}
        <PixelButton primary onclick={() => onConfirm(trade.id, player.id)}>Trade with {player.name}</PixelButton>
      {/each}
    </div>
  {:else if !accepted.length}
    <p class="muted hint">Waiting for a settler to accept.</p>
  {/if}
  <div class="actions"><PixelButton onclick={() => onCancel(trade.id)}>Cancel offer</PixelButton></div>
{:else if view.legal.canRespondToTrade}
  {#if ownResponse === 'accepted'}
    <p class="muted hint">Accepted. Waiting for {proposer?.name ?? 'the proposer'} to confirm.</p>
  {/if}
  <div class="actions">
    <PixelButton primary disabled={!canAccept} onclick={() => onRespond(trade.id, true)}>Accept</PixelButton>
    <PixelButton disabled={ownResponse === 'declined'}
      onclick={() => onRespond(trade.id, false)}>Decline</PixelButton>
  </div>
{/if}

<style>
  header { display: flex; align-items: center; gap: 6px; margin-bottom: 7px; color: var(--px-gold); }
  h2 { margin: 0; font-size: 1em; font-weight: 800; overflow-wrap: anywhere; }
  .terms { display: grid; grid-template-columns: 42px minmax(0, 1fr); align-items: start; gap: 6px; padding: 4px 0; }
  .terms > span { font-size: var(--small); padding-top: 4px; }
  .terms ul { display: flex; flex-wrap: wrap; gap: 4px; }
  .terms li { display: flex; align-items: center; gap: 2px; padding: 2px 4px; background: var(--px-deep); }
  .responses { display: grid; gap: 4px; margin-top: 6px; }
  .responses li { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: var(--small); }
  .responses li > span:first-child { overflow-wrap: anywhere; }
  .declined, .unable { color: var(--danger); }
  .accepted { color: var(--success); }
  .hint { margin: 8px 0 0; font-size: var(--small); }
  .choose { display: grid; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 2px solid var(--line-soft); }
  .choose p { margin: 0; font-size: var(--small); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .actions :global(.btn) { flex: 1 0 auto; }
</style>
