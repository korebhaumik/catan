<script lang="ts">
  import type { TradeOffer } from '@catan/game-engine';
  import type { TradeSummary, TradeTone } from '$lib/game/tradeSummary';
  import PixelButton from '$lib/ui/PixelButton.svelte';

  let { trade, summary, canAccept, onRespond, onConfirm, onCancel, onHide }: {
    trade: TradeOffer;
    summary: TradeSummary;
    canAccept: boolean;
    onRespond: (offerId: string, accept: boolean) => void;
    onConfirm: (offerId: string, partnerId: string) => void;
    onCancel: (offerId: string) => void;
    onHide: () => void;
  } = $props();

  function status(playerId: string): { label: string; tone: TradeTone } {
    const response = trade.responses[playerId];
    if (response === 'declined') return { label: 'Declined', tone: 'declined' };
    if (response !== 'accepted') return { label: 'Waiting', tone: 'waiting' };
    return summary.own && !summary.unpayable && !summary.partners.some((player) => player.id === playerId)
      ? { label: 'Can’t afford', tone: 'unable' }
      : { label: 'Accepted', tone: 'accepted' };
  }
</script>

<ul class="responses" aria-label="Trade responses" aria-live="polite">
  {#each summary.responders as player (player.id)}
    {@const chip = status(player.id)}
    <li>
      <span>{player.name}</span>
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
        <PixelButton primary onclick={() => onConfirm(trade.id, player.id)}>Trade with {player.name}</PixelButton>
      {/each}
    </div>
  {/if}
  <div class="actions"><PixelButton onclick={() => onCancel(trade.id)}>Cancel offer</PixelButton></div>
{:else if summary.canRespond}
  {#if summary.response === 'accepted'}
    <p class="muted hint">Waiting for {summary.proposer?.name ?? 'the proposer'} to confirm.</p>
  {/if}
  <div class="actions">
    <PixelButton primary={summary.response !== 'declined'} disabled={!canAccept || summary.response === 'accepted'} onclick={() => onRespond(trade.id, true)}>Accept</PixelButton>
    {#if summary.response === 'declined'}
      <PixelButton primary onclick={onHide}>Hide</PixelButton>
    {:else}
      <PixelButton onclick={() => onRespond(trade.id, false)}>Decline</PixelButton>
    {/if}
  </div>
{/if}

<style>
  .responses { display: grid; gap: 4px; }
  .responses li { display: flex; align-items: center; justify-content: space-between; gap: 4px; font-size: var(--small); }
  .responses li > span:first-child { overflow-wrap: anywhere; }
  .waiting { color: var(--muted); }
  .declined, .unable { color: var(--danger); }
  .accepted { color: var(--success); }
  .hint { margin: 8px 0 0; font-size: var(--small); }
  .choose { display: grid; gap: 6px; margin-top: 8px; }
  .choose p { margin: 0; font-size: var(--small); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .actions :global(.btn) { flex: 1 0 auto; }
</style>
