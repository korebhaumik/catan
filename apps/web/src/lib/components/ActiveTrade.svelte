<script lang="ts">
  import { untrack } from 'svelte';
  import { emptyResources, hasResources, RESOURCES, tradeTerms, type Resource, type ResourceMap, type TradeOffer } from '@catan/game-engine';
  import type { TradeSummary, TradeTone } from '$lib/game/tradeSummary';
  import { resourceFaces } from '$lib/sprites/resourceFaces';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { resourceLabels } from '$lib/ui/presentation';
  import TradeCards from './TradeCards.svelte';

  let { trade, summary, hand = emptyResources(), onRespond, onConfirm, onCancel, onHide }: {
    trade: TradeOffer;
    summary: TradeSummary;
    hand?: ResourceMap;
    onRespond: (offerId: string, accept: boolean, choice?: ResourceMap) => void;
    onConfirm: (offerId: string, partnerId: string, choice?: ResourceMap) => void;
    onCancel: (offerId: string) => void;
    onHide: () => void;
  } = $props();

  const any = $derived(trade.any);
  const mine = $derived(any && !summary.own ? trade.choices?.[summary.viewerId ?? ''] : undefined);
  /** Cards named for a "?", oldest first, so a further pick replaces the first one. */
  let picks = $state<Resource[]>(untrack(() => RESOURCES.flatMap((resource) => Array<Resource>(mine?.[resource] ?? 0).fill(resource))));
  const choice = $derived.by(() => {
    const cards = emptyResources();
    for (const resource of picks) cards[resource] += 1;
    return cards;
  });
  const canAccept = $derived((!any || picks.length === any.count) && hasResources(hand, tradeTerms(trade, choice).request));
  // An answer already given can still be changed to other cards until the proposer confirms.
  const settled = $derived(summary.response === 'accepted' && (!any || RESOURCES.every((resource) => mine?.[resource] === choice[resource])));

  function available(resource: Resource): boolean {
    if (!any) return false;
    if (any.side === 'offer') return trade.request[resource] === 0;
    return trade.offer[resource] === 0 && hand[resource] > trade.request[resource];
  }

  function pick(resource: Resource) {
    if (!any) return;
    const next = [...picks, resource];
    if (any.side === 'request' && next.filter((card) => card === resource).length > hand[resource] - trade.request[resource]) {
      // No more of these in hand: put them back and start this card over.
      picks = picks.filter((card) => card !== resource);
      return;
    }
    picks = next.slice(-any.count);
  }

  function status(playerId: string): { label: string; tone: TradeTone } {
    const response = trade.responses[playerId];
    if (response === 'declined') return { label: 'Declined', tone: 'declined' };
    if (response !== 'accepted') return { label: 'Waiting', tone: 'waiting' };
    return summary.own && !summary.unpayable && !summary.partners.some((player) => player.id === playerId)
      ? { label: any?.side === 'offer' ? 'You can’t pay' : 'Can’t afford', tone: 'unable' }
      : { label: 'Accepted', tone: 'accepted' };
  }
</script>

<ul class="responses" aria-label="Trade responses" aria-live="polite">
  {#each summary.responders as player (player.id)}
    {@const chip = status(player.id)}
    {@const named = trade.choices?.[player.id]}
    <li>
      <span>{player.name}</span>
      {#if named}<span class="named"><span class="muted">{any?.side === 'offer' ? 'wants' : 'gives'}</span><TradeCards resources={named} /></span>{/if}
      <span class={chip.tone}>{chip.label}</span>
    </li>
  {/each}
</ul>
{#if summary.own}
  {#if summary.unpayable}
    <p class="muted hint">You no longer hold these cards. Only you can see this.</p>
  {:else if summary.partners.length}
    <!-- The proposer picks one of the settlers who accepted; only that choice moves cards. -->
    <div class="choose" role="group" aria-label="Choose a trade partner">
      {#if summary.partners.length > 1}<p class="muted">Choose who to trade with:</p>{/if}
      {#each summary.partners as player (player.id)}
        <PixelButton primary onclick={() => onConfirm(trade.id, player.id, trade.choices?.[player.id])}>Trade with {player.name}</PixelButton>
      {/each}
    </div>
  {/if}
  <div class="actions"><PixelButton onclick={() => onCancel(trade.id)}>Cancel offer</PixelButton></div>
{:else if summary.canRespond}
  {#if any}
    <div class="pick" role="group" aria-label={any.side === 'offer' ? 'Cards you want' : 'Cards you give'}>
      <p class="muted">Choose {any.count} {any.count === 1 ? 'card' : 'cards'} to {any.side === 'offer' ? `ask ${summary.proposer?.name ?? 'the proposer'} for` : 'give'}{any.count > 1 ? ` (${picks.length}/${any.count})` : ''}:</p>
      <div class="faces">
        {#each RESOURCES as resource (resource)}
          <button type="button" aria-label={resourceLabels[resource]} title={resourceLabels[resource]}
            aria-pressed={choice[resource] > 0} disabled={!available(resource)} onclick={() => pick(resource)}>
            <img src={resourceFaces[resource]} alt="" draggable="false" />
            {#if any.count > 1 && choice[resource]}<b>{choice[resource]}</b>{/if}
          </button>
        {/each}
      </div>
    </div>
  {/if}
  {#if settled}
    <p class="muted hint">Waiting for {summary.proposer?.name ?? 'the proposer'} to confirm.</p>
  {/if}
  <div class="actions">
    <PixelButton primary={summary.response !== 'declined'} disabled={!canAccept || settled}
      onclick={() => onRespond(trade.id, true, any ? choice : undefined)}>{summary.response === 'accepted' && !settled ? 'Change' : 'Accept'}</PixelButton>
    {#if summary.response === 'declined'}
      <PixelButton primary onclick={onHide}>Hide</PixelButton>
    {:else}
      <PixelButton onclick={() => onRespond(trade.id, false)}>Decline</PixelButton>
    {/if}
  </div>
{/if}

<style>
  .responses { display: grid; gap: 4px; }
  .responses li { display: flex; align-items: center; gap: 8px; font-size: var(--small); }
  .responses li > span:first-child { flex: 1; overflow-wrap: anywhere; }
  .named { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 6px; }
  .waiting { color: var(--muted); }
  .declined, .unable { color: var(--danger); }
  .accepted { color: var(--success); }
  .hint { margin: 8px 0 0; font-size: var(--small); }
  .choose { display: grid; gap: 6px; margin-top: 8px; }
  .choose p, .pick p { margin: 0; font-size: var(--small); }
  .pick { display: grid; gap: 6px; margin-top: 8px; }
  .faces { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .faces button { position: relative; height: 44px; padding: 0; background: var(--px-deep); border: 2px solid var(--px-ink); }
  .faces img { width: 100%; height: 100%; object-fit: cover; image-rendering: pixelated; }
  .faces button[aria-pressed='true'] { outline: 3px solid var(--px-gold); }
  .faces button:focus-visible { outline: 3px solid var(--px-ivory); }
  .faces button:disabled { opacity: .3; filter: grayscale(.8); }
  .faces b { position: absolute; right: 0; bottom: 0; min-width: 16px; padding: 1px 3px; color: var(--px-ink); background: var(--px-gold); font: 800 12px/1.1 var(--font-label); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .actions :global(.btn) { flex: 1 0 auto; }
</style>
