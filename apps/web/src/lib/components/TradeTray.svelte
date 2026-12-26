<script lang="ts">
  import { untrack } from 'svelte';
  import { RESOURCES, type GameView, type ResourceMap } from '@catan/game-engine';
  import { nextOpenTrade, summarizeTrade, type OpenTrade } from '$lib/game/tradeSummary';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { resourceLabels, tableAvatar } from '$lib/ui/presentation';
  import ActiveTrade from './ActiveTrade.svelte';

  let { view, onRespond, onConfirm, onCancel }: {
    view: GameView;
    onRespond: (offerId: string, accept: boolean) => void;
    onConfirm: (offerId: string, partnerId: string) => void;
    onCancel: (offerId: string) => void;
  } = $props();

  const uid = $props.id();
  const offers = $derived(view.trades.map((trade) => ({ trade, summary: summarizeTrade(view, trade) })));
  let open = $state.raw<OpenTrade>({ id: null, chosen: false });
  let seenNeedy: string[] = [];
  let tray = $state<HTMLElement>();

  $effect.pre(() => {
    const ids = offers.map(({ trade }) => trade.id);
    const needy = offers.filter(({ summary }) => summary.needsViewer).map(({ trade }) => trade.id);
    untrack(() => { open = nextOpenTrade(open, ids, needy, seenNeedy); });
    seenNeedy = needy;
  });

  // In a small window the tray scrolls: bring an offer that opens into sight, moving only the tray.
  const openId = $derived(open.id);
  $effect(() => {
    if (!openId || !tray) return;
    const offer = document.getElementById(`${uid}-${openId}`)?.parentElement;
    if (offer && offer.offsetTop + offer.offsetHeight > tray.scrollTop + tray.clientHeight) tray.scrollTop = offer.offsetTop;
  });
</script>

{#snippet cards(resources: ResourceMap)}
  {#each RESOURCES.filter((resource) => resources[resource] > 0) as resource (resource)}
    <span class="card" title={`${resources[resource]} ${resourceLabels[resource]}`}>
      <b>{resources[resource]}</b><PixelSprite name={resource} scale={1.3} label={resourceLabels[resource]} />
    </span>
  {/each}
{/snippet}

<aside class="tray plate" aria-label={offers.length === 1 ? 'Active trade' : 'Active trades'} bind:this={tray}>
  {#each offers as { trade, summary } (trade.id)}
    {@const expanded = open.id === trade.id}
    <section class="offer" class:needs={summary.needsViewer}>
      <button type="button" class="head" aria-expanded={expanded} aria-controls={`${uid}-${trade.id}`}
        onclick={() => open = { id: expanded ? null : trade.id, chosen: true }}>
        <PixelSprite name={tableAvatar(summary.proposer?.color)} scale={1.7} />
        <span class="who">{summary.own ? 'Your offer' : `${summary.proposer?.name ?? 'A settler'}’s offer`}</span>
        <!-- Opened offers list every answer below. -->
        <span class={`state ${summary.status.tone}`}>{expanded ? '' : summary.status.label}</span>
        <span class="deal">
          <span class="sr-only">Gives</span>{@render cards(trade.offer)}
          <span class="for" aria-hidden="true"></span><span class="sr-only">for</span>{@render cards(trade.request)}
        </span>
        <span class="chevron" aria-hidden="true"></span>
      </button>
      {#if expanded}
        <div class="body" id={`${uid}-${trade.id}`}><ActiveTrade {trade} {summary} {onRespond} {onConfirm} {onCancel}
          canAccept={view.legal.commands.some((command) => command.type === 'respondTrade' && command.offerId === trade.id && command.accept)} /></div>
      {/if}
    </section>
  {/each}
</aside>

<style>
  .tray { position: relative; flex: 0 1 auto; min-height: 0; overflow: auto; --plate: var(--panel-2); animation: hail 420ms steps(7, end); }
  /* Rises in place: sliding in from the side would let the table scroll sideways. */
  @keyframes hail { from { translate: 0 28px; opacity: 0; } 60% { translate: 0 -5px; opacity: 1; } }
  .offer + .offer { border-top: 2px solid var(--px-ink); }
  .needs { box-shadow: inset 4px 0 0 var(--px-gold); }
  .head {
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto 10px; align-items: center; gap: 2px 8px;
    width: 100%; min-height: 48px; padding: 6px 10px; color: var(--text); text-align: left;
  }
  .head:hover { background: var(--panel-3); }
  .head > :global(.pixel-sprite) { grid-row: 1 / 3; }
  .who { font-size: var(--small); font-weight: 800; color: var(--px-gold); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .state { font: 700 var(--fs-label)/1.2 var(--font-label); color: var(--muted); white-space: nowrap; }
  .accepted { color: var(--success); }
  .declined, .unable { color: var(--danger); }
  .answer { color: var(--px-gold); }
  .deal { grid-column: 2 / 4; display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; }
  .card { display: inline-flex; align-items: center; gap: 3px; font-size: var(--small); }
  .for { width: 9px; height: 10px; margin: 0 2px; background: var(--muted); clip-path: polygon(0 35%, 50% 35%, 50% 0, 100% 50%, 50% 100%, 50% 65%, 0 65%); }
  .chevron { grid-column: 4; grid-row: 1 / 3; width: 10px; height: 6px; background: var(--muted); clip-path: polygon(0 0, 100% 0, 50% 100%); rotate: -90deg; }
  [aria-expanded='true'] .chevron { rotate: 0deg; }
  .body { padding: 2px 10px 10px 12px; }
</style>
