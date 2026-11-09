<script lang="ts">
  import { RESOURCES, isTradeResponder, type GameView, type ResourceMap, type TradeOffer } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  let { view, trade, onRespond, onCancel }: {
    view: GameView;
    trade: TradeOffer;
    onRespond: (offerId: string, accept: boolean) => void;
    onCancel: (offerId: string) => void;
  } = $props();

  const ownOffer = $derived(view.viewerId === trade.proposer);
  const proposer = $derived(view.players.find((player) => player.id === trade.proposer));
  const responders = $derived(view.players.filter((player) => isTradeResponder(view, player.id)));
  const canAccept = $derived(view.legal.commands.some((command) =>
    command.type === 'respondTrade' && command.offerId === trade.id && command.accept));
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
    {@const declined = trade.responses[player.id] === 'declined'}
    <li>
      <span>{player.name}</span>
      <span class:declined class="chip">{declined ? 'Declined' : 'Waiting'}</span>
    </li>
  {/each}
</ul>
{#if ownOffer}
  <div class="actions"><PixelButton onclick={() => onCancel(trade.id)}>Cancel offer</PixelButton></div>
{:else if view.legal.canRespondToTrade}
  <div class="actions">
    <PixelButton primary disabled={!canAccept} onclick={() => onRespond(trade.id, true)}>Accept</PixelButton>
    <PixelButton disabled={trade.responses[view.viewerId ?? ''] === 'declined'}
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
  .declined { color: var(--danger); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .actions :global(.btn) { flex: 1 0 auto; }
</style>
