<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { BOARD_MAPS, canOfferToActiveBot, defaultBoardMap } from '@catan/game-engine';
  import type { DevCardInstance, DevCardType, EdgeId, GameEvent, HexId, PlayerId, Resource, ResourceMap, VertexId } from '@catan/game-engine';
  import type { GameSession } from '$lib/game/session';
  import Board from '$lib/board/Board.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import SettingsButton from '$lib/ui/SettingsButton.svelte';
  import TopBar from '$lib/ui/TopBar.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';
  import { devCards, developmentFromEvent, tableAvatar, type AwardNotice } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';
  import { playCue, stopEffects } from '$lib/audio/mixer';
  import { playGameCues } from '$lib/audio/gameCues';
  import ActionBar from './ActionBar.svelte';
  import BankInventory from './BankInventory.svelte';
  import BuildCosts from './BuildCosts.svelte';
  import Dice from './Dice.svelte';
  import PlayerRail from './PlayerRail.svelte';
  import Hand from './Hand.svelte';
  import TradePanel from './TradePanel.svelte';
  import ActiveTrade from './ActiveTrade.svelte';
  import EventLog from './EventLog.svelte';
  import DiscardModal from './DiscardModal.svelte';
  import GameOverModal from './GameOverModal.svelte';
  import DevCardModal from './DevCardModal.svelte';
  import TurnClock from './TurnClock.svelte';
  import AwardAnnouncement from './AwardAnnouncement.svelte';
  import PauseButton from './PauseButton.svelte';
  import PauseDialog from './PauseDialog.svelte';

  let { session, roomCode = null, connectionLabel = null, onLeave = null, onDownloadReplay = null }: {
    session: GameSession;
    roomCode?: string | null;
    connectionLabel?: string | null;
    onLeave?: (() => void) | null;
    onDownloadReplay?: (() => void) | null;
  } = $props();

  const settings = getSettings();
  let mode = $state<'idle' | 'settlement' | 'road' | 'city' | 'robber'>('idle');
  let devModal = $state<'yearOfPlenty' | 'monopoly' | null>(null);
  let tradeOpen = $state(false);
  let tradePopup: HTMLElement | undefined = $state();
  let drawer = $state<'settlers' | 'journal' | null>(null);
  let highlightedPlayerId = $state<PlayerId | null>(null);
  let reviewedGame = $state<string | null>(null);
  let resultsControl = $state<HTMLElement>();

  const view = $derived(session.view);
  const spectating = $derived(session.spectating === true);
  const pause = $derived(session.pause);
  const paused = $derived(pause?.paused ?? false);
  const pauseVote = $derived(pause?.vote);
  const phase = $derived(view?.phase);
  const finished = $derived(phase?.kind === 'gameOver');
  const reviewing = $derived(finished && reviewedGame === view?.gameId);
  const reviewWinner = $derived(view?.players.find((player) => player.id === view?.winnerId));
  const active = $derived(phase?.kind === 'setup' ? view?.players[phase.seatIndex]
    : view?.players.find((player) => player.id === view?.turn.playerId));
  const myTurn = $derived(active?.id === view?.viewerId);
  const discardAmount = $derived(view?.legal.discardAmount ?? 0);
  const stealTargets = $derived(phase?.kind === 'steal' && phase.playerId === session.humanId ? phase.candidates : []);
  const moveRobber = $derived(phase?.kind === 'robber' && phase.playerId === session.humanId);
  const forced = $derived(discardAmount > 0 || stealTargets.length > 0 || moveRobber || phase?.kind === 'gameOver');
  const phaseLabel = $derived(phase?.kind === 'setup' ? `Setup / Round ${phase.round}`
    : phase?.kind === 'discard' || phase?.kind === 'robber' || phase?.kind === 'steal' ? 'Robber'
    : phase?.kind === 'gameOver' ? 'Voyage complete' : `Turn ${view?.turnNumber ?? 1}`);
  const pausedStep = $derived(phase?.kind === 'discard' ? 'Discard resources'
    : phase?.kind === 'robber' ? 'Move the robber'
    : phase?.kind === 'steal' ? 'Choose a player to rob' : phaseLabel);

  const guidance = $derived.by(() => {
    if (!phase) return '';
    if (phase.kind === 'setup') {
      if (!myTurn) return `${active?.name ?? 'A settler'} is placing a starting ${phase.step}.`;
      return phase.step === 'settlement' ? 'Place your starting settlement on a marked intersection.'
        : 'Place a road connected to your new settlement.';
    }
    if (phase.kind === 'discard') return discardAmount ? `Choose ${discardAmount} resources to discard.` : 'Waiting for settlers to discard.';
    if (phase.kind === 'robber') return moveRobber ? 'Move the robber to a highlighted tile.' : 'Waiting for the robber to move.';
    if (phase.kind === 'steal') return stealTargets.length ? 'Choose a player to rob.' : 'The robber is choosing a target.';
    if (phase.kind === 'gameOver') return 'Pan or zoom to inspect the map.';
    if (spectating) return `${active?.name ?? 'A settler'} is taking their turn.`;
    if (!myTurn) {
      if (view && canOfferToActiveBot(view, view.viewerId)) return `You can offer a trade to ${active?.name ?? 'the active settler'}.`;
      return `${active?.name ?? 'A settler'} is taking their turn.`;
    }
    if (mode !== 'idle') return `Choose a highlighted location for your ${mode}.`;
    if (!phase.hasRolled) return 'Roll the dice to start your turn.';
    return 'Build, trade, or end your turn.';
  });

  // Keep the turn toast in the header whenever the space between the chips and the icons can hold it.
  const HEADER_TOAST_MIN = 360;
  let topBar = $state<HTMLElement>();
  let toastInHeader = $state(false);
  $effect(() => {
    const bar = topBar;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const lead = bar.querySelector<HTMLElement>('.lead');
    const nav = bar.querySelector<HTMLElement>('nav');
    if (!lead || !nav) return;
    const measure = () => {
      const leadEnd = lead.lastElementChild?.getBoundingClientRect().right;
      const navStart = nav.firstElementChild?.getBoundingClientRect().left;
      if (leadEnd === undefined || navStart === undefined || getComputedStyle(lead).display === 'contents') {
        toastInHeader = false;
        return;
      }
      // Rects include the interface zoom; compare in layout pixels with a gap on both sides.
      const zoom = bar.getBoundingClientRect().width / (bar.offsetWidth || 1);
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0;
      toastInHeader = (navStart - leadEnd) / zoom - gap * 2 >= HEADER_TOAST_MIN;
    };
    const observer = new ResizeObserver(measure);
    for (const element of [bar, ...lead.children, ...nav.children]) observer.observe(element);
    measure();
    return () => observer.disconnect();
  });

  const turnKey = $derived(`${view?.gameId}:${phase?.kind}:${view?.turnNumber}`);
  $effect(() => {
    void turnKey;
    mode = 'idle';
    devModal = null;
  });
  $effect(() => {
    if (forced || view?.trade) tradeOpen = false;
    if (forced) drawer = null;
  });

  let seenGame: string | undefined;
  let seenSeq = 0;
  let lastSnapshot: typeof view = null;
  let audioResync = false;
  let rolling = $state(false);
  let rollKey = $state(0);
  let production = $state<GameEvent | null>(null);
  let built = $state<GameEvent | null>(null);
  let devNotice = $state<{ type: DevCardType; bought: boolean; seq: number } | null>(null);
  let awardNotices = $state<AwardNotice[]>([]);
  const awardNotice = $derived(awardNotices[0] ?? null);
  $effect(() => {
    if (!awardNotice) return;
    const timer = setTimeout(() => awardNotices = awardNotices.slice(1), 3600);
    return () => clearTimeout(timer);
  });
  let rollTimer: ReturnType<typeof setTimeout>;
  let harvestTimer: ReturnType<typeof setTimeout>;
  let smokeTimer: ReturnType<typeof setTimeout>;
  let devNoticeTimer: ReturnType<typeof setTimeout>;

  $effect(() => {
    const snapshot = view;
    if (!snapshot) return;
    const { gameId, seq, log, viewerId } = snapshot;
    const connected = !connectionLabel;
    const reduced = settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
    untrack(() => {
      if (!connected) {
        if (!audioResync) stopEffects();
        audioResync = true;
        awardNotices = [];
      }
      const playLive = connected && !audioResync;
      // The first new snapshot after a reconnect can contain several turns of history.
      if (connected && snapshot !== lastSnapshot) audioResync = false;
      lastSnapshot = snapshot;
      if (seenGame !== gameId) {
        if (seenGame) stopEffects();
        seenGame = gameId;
        seenSeq = seq;
        clearTimeout(rollTimer);
        clearTimeout(harvestTimer);
        clearTimeout(smokeTimer);
        clearTimeout(devNoticeTimer);
        rolling = false;
        production = null;
        built = null;
        devNotice = null;
        awardNotices = [];
        highlightedPlayerId = null;
        if (seq === 0 && playLive) playCue('launch');
        return;
      }
      if (seq <= seenSeq) return;
      const events = log.filter((event) => event.seq > seenSeq);
      seenSeq = seq;
      if (playLive) {
        playGameCues(events, viewerId);
        for (const event of events) {
          if (event.type !== 'longestRoadChanged' && event.type !== 'largestArmyChanged') continue;
          const holder = snapshot.players.find((player) => player.id === event.data?.holder);
          if (holder) awardNotices.push({
            seq: event.seq,
            award: event.type === 'longestRoadChanged' ? 'longestRoad' : 'largestArmy',
            holderName: holder.name,
          });
        }
        const recent = events.map((event) => ({ event, type: developmentFromEvent(event, viewerId) }))
          .findLast(({ type }) => type !== undefined);
        if (recent?.type) {
          clearTimeout(devNoticeTimer);
          devNotice = { type: recent.type, bought: recent.event.type === 'devCardBought', seq: recent.event.seq };
          devNoticeTimer = setTimeout(() => devNotice = null, 2800);
        }
      }
      const roll = events.findLast((event) => event.type === 'diceRolled');
      if (roll) {
        const harvest = events.findLast((event) => event.type === 'resourcesProduced' && event.seq > roll.seq) ?? null;
        clearTimeout(rollTimer);
        clearTimeout(harvestTimer);
        production = null;
        const settle = () => {
          rolling = false;
          rollKey = roll.seq;
          production = harvest;
          harvestTimer = setTimeout(() => production = null, 1200);
        };
        if (reduced) settle();
        else {
          rolling = true;
          rollTimer = setTimeout(settle, 370);
        }
      }
      const placement = events.findLast((event) => ['setupSettlementPlaced', 'setupRoadPlaced', 'roadBuilt', 'settlementBuilt', 'cityBuilt'].includes(event.type));
      if (placement) {
        clearTimeout(smokeTimer);
        built = placement;
        smokeTimer = setTimeout(() => built = null, 680);
      }
    });
  });

  $effect(() => () => {
    clearTimeout(rollTimer);
    clearTimeout(harvestTimer);
    clearTimeout(smokeTimer);
    clearTimeout(devNoticeTimer);
    stopEffects();
  });
  $effect(() => { if (session.error) playCue('error'); });

  $effect(() => {
    const deadline = session.turnDeadline;
    if (!myTurn || deadline == null) return;
    const delay = deadline - Date.now() - 5000;
    if (delay < 0) return;
    const warning = setTimeout(() => playCue('clock'), delay);
    return () => clearTimeout(warning);
  });

  const gains = $derived((production?.data?.production as Record<string, ResourceMap> | undefined)?.[view?.viewerId ?? ''] ?? {});

  function onVertex(vertexId: VertexId) {
    if (phase?.kind === 'setup' && phase.step === 'settlement') {
      session.send({ type: 'placeSetupSettlement', vertexId });
    } else if (mode === 'settlement' || mode === 'city') {
      session.send({ type: mode === 'city' ? 'buildCity' : 'buildSettlement', vertexId });
      mode = 'idle';
    }
  }

  function onEdge(edgeId: EdgeId) {
    if (phase?.kind === 'setup' && phase.step === 'road') {
      session.send({ type: 'placeSetupRoad', edgeId });
    } else if (mode === 'road') {
      session.send({ type: 'buildRoad', edgeId });
      mode = 'idle';
    }
  }

  function onHex(hexId: HexId) {
    if (moveRobber) session.send({ type: 'moveRobber', hexId });
  }

  function onPlayDevCard(card: DevCardInstance) {
    switch (card.type) {
      case 'knight': session.send({ type: 'playKnight' }); break;
      case 'roadBuilding': session.send({ type: 'playRoadBuilding' }); break;
      case 'yearOfPlenty': devModal = 'yearOfPlenty'; break;
      case 'monopoly': devModal = 'monopoly'; break;
    }
  }

  function onDevConfirm(value: [Resource, Resource] | Resource) {
    if (Array.isArray(value)) session.send({ type: 'playYearOfPlenty', resources: value });
    else session.send({ type: 'playMonopoly', resource: value });
    devModal = null;
  }

  function onRestart() {
    mode = 'idle';
    devModal = null;
    tradeOpen = false;
    session.restart();
  }

  function togglePlayerHighlight(playerId: PlayerId) {
    highlightedPlayerId = highlightedPlayerId === playerId ? null : playerId;
    if (drawer === 'settlers') drawer = null;
  }

  async function reviewBoard() {
    reviewedGame = view?.gameId ?? null;
    await tick();
    resultsControl?.querySelector('button')?.focus();
  }
</script>

{#snippet turnToast()}
  <!-- One live region: in the header while it fits beside the brand, chips and icons, otherwise a strip under the header. -->
  <div class="turn-toast-region" class:in-header={toastInHeader} aria-live="polite">
    {#key guidance}
      <div class="turn-strip" class:robber-step={moveRobber} class:mine={myTurn && !finished}>
        <PixelSprite name={finished ? 'compass' : moveRobber ? 'robber' : phase?.kind === 'setup' ? 'settlement' : 'hourglass'} scale={toastInHeader ? 1.1 : 1.3} />
        {#if !finished}<span class="turn-tag">{moveRobber ? 'Robber' : myTurn ? 'Your turn' : active?.name ?? 'Table'}</span>{/if}
        <span class="turn-message">{guidance}</span>
      </div>
    {/key}
  </div>
{/snippet}

{#snippet pauseControl()}
  {#if pauseVote || !roomCode}
    <div class="dialog-pause">
      <PauseButton {paused} vote={pauseVote} disabled={!!connectionLabel} onVote={(vote) => session.setPauseVote(true, vote)} />
    </div>
  {/if}
{/snippet}

{#if view}
  <AwardAnnouncement notice={awardNotice} />
  <div class="table-shell">
    <TopBar label="Table navigation" context={toastInHeader ? turnToast : undefined} bind:element={topBar}>
      {#snippet meta()}
        <div class="table-tags">
          {#if roomCode}<span class="chip">Room {roomCode}</span>{/if}
          {#if spectating}<span class="chip spectator-chip"><PixelIcon name="eye" size={14} /> Spectating</span>{/if}
          <span class="chip chip-accent" class:paused><i class="chip-dot"></i>{paused ? 'Paused' : phaseLabel}</span>
        </div>
      {/snippet}
      {#snippet actions()}
        <div class="header-icons">
          {#if phase?.kind !== 'gameOver' && (pauseVote || !roomCode)}
            <PauseButton iconOnly {paused} vote={pauseVote} disabled={!!connectionLabel} onVote={(vote) => session.setPauseVote(true, vote)} />
          {/if}
          {#if onLeave}
            <PixelButton class="btn-icon" aria-label="Leave room" title="Leave room" onclick={onLeave}><PixelIcon name="leave" /></PixelButton>
          {:else}
            <a class="btn btn-icon" href="/" aria-label="Home" title="Home"><PixelIcon name="home" /></a>
          {/if}
          <SettingsButton iconOnly />
        </div>
      {/snippet}
    </TopBar>

    {#if !toastInHeader}{@render turnToast()}{/if}

    {#if connectionLabel && !paused}
      <p class="notice" role="status">{connectionLabel}</p>
    {/if}
    {#if session.error && !paused}
      {#key session.error}<p class="notice error" role="alert">{session.error}</p>{/key}
    {/if}

    {#if reviewing}
      <div class="review-bar" bind:this={resultsControl}>
        <div class="review-summary">
          <PixelSprite name="compass" scale={1.4} />
          <div><strong>Board review</strong>{#if reviewWinner}<span>{reviewWinner.name} won</span>{/if}</div>
        </div>
        <PixelButton primary icon="crown" onclick={() => { reviewedGame = null; }}>Show Results</PixelButton>
      </div>
    {/if}

    <main class="table-grid" inert={paused}>
      <aside class="settlers desktop-rail" aria-label="Settlers">
        <PlayerRail {view} activeId={finished ? '' : active?.id ?? ''} {highlightedPlayerId} onHighlight={togglePlayerHighlight} />
        <div class="table-stamp"><PixelSprite name="compass" scale={1} /><span>FIRST TO {view.config.victoryPoints} VP</span></div>
      </aside>

      <section class="center" aria-label="Island table">
        <div class="chart panel panel-timber frame-corners pixel-enter">
          <header class="chart-heading">
            <div class="chart-title">
              <PixelWord text="ISLAND MAP" /><h1 class="sr-only">Island map</h1>
              <span>{BOARD_MAPS[view.config.mapId ?? defaultBoardMap(view.config.playerCount)].name.toUpperCase()} · {view.config.playerCount} SETTLERS</span>
            </div>
            {#if !finished}<div class="roll-display">
              {#if session.turnDeadline != null}<TurnClock deadline={session.turnDeadline} />{/if}
              <Dice dice={view.lastDice} {rolling} {rollKey} />
              <span>{view.lastDice && !rolling ? view.lastDice[0] + view.lastDice[1] : '—'}</span>
            </div>{/if}
          </header>
          <div class="map-stage" class:review-stage={finished}>
            {#key view.gameId}
              <Board {view} mode={finished ? 'idle' : mode} {onVertex} {onEdge} {onHex}
                production={finished ? null : production} built={finished ? null : built} {highlightedPlayerId} />
            {/key}
            {#if view.trade && !forced}
              <aside class="trade-popup panel frame-corners" aria-label="Active trade" tabindex="-1" bind:this={tradePopup}>
                <ActiveTrade {view} trade={view.trade}
                  onRespond={(offerId, accept) => session.send({ type: 'respondTrade', offerId, accept })}
                  onConfirm={(offerId, partnerId) => session.send({ type: 'confirmTrade', offerId, partnerId })}
                  onCancel={(offerId) => session.send({ type: 'cancelTrade', offerId })} />
              </aside>
            {/if}
            <div class="dev-notices" role="status">
              {#if devNotice && !finished}
                {#key devNotice.seq}
                  <div class="dev-notice panel">
                    <PixelSprite name={devCards[devNotice.type].art} scale={2} />
                    <span>{devNotice.bought ? 'You drew' : 'Played'} <strong>{devCards[devNotice.type].name}</strong></span>
                  </div>
                {/key}
              {/if}
            </div>
          </div>
          {#if !finished && !spectating}
            <ActionBar {view} {mode}
            onRoll={() => session.send({ type: 'rollDice' })}
            onEndTurn={() => session.send({ type: 'endTurn' })}
            onBuild={(kind) => mode = mode === kind ? 'idle' : kind}
            onBuyDev={() => session.send({ type: 'buyDevCard' })}
            onTrade={() => {
              if (view.trade) tradePopup?.focus();
              else tradeOpen = true;
            }} />
          {/if}
        </div>

        {#if !finished && !spectating}<Hand {view} onPlay={onPlayDevCard} {gains} {forced} />{/if}
        {#if spectating}
          <!-- Spectators have no hand, so narrow screens show the settlers in its place instead of behind a drawer. -->
          <section class="spectator-settlers" aria-label="Settlers">
            <PlayerRail {view} activeId={finished ? '' : active?.id ?? ''} {highlightedPlayerId} onHighlight={togglePlayerHighlight} />
          </section>
        {/if}
        <nav class="drawers" aria-label="Table panels">
          {#if !spectating}<PixelButton icon="crown" onclick={() => drawer = 'settlers'}>Settlers</PixelButton>{/if}
          <PixelButton icon="book" onclick={() => drawer = 'journal'}>Log &amp; build costs</PixelButton>
        </nav>
      </section>

      <aside class="ledger desktop-rail" aria-label="Island journal">
        <h2 class="pixel-section-title"><PixelSprite name="compass" scale={1.1} /><PixelWord text="CAPTAINS DESK" /><span class="sr-only">Captain’s desk</span></h2>
        <EventLog {view} />
        {#if view.bank}<BankInventory bank={view.bank} devCardsRemaining={view.devCardsRemaining} />{/if}
        <BuildCosts />
        <div class="port-note">
          <PixelSprite name="ship" scale={2.2} />
          <div><b>Harbor rates</b><p>Settle beside a port for a better bank exchange.</p></div>
        </div>
      </aside>
    </main>

    <footer><span class="mouse-hint">SCROLL TO ZOOM · DRAG TO PAN · ARROWS TO MOVE</span><span class="touch-hint">PINCH TO ZOOM · DRAG TO PAN</span>
      {#if session.canRestart !== false && phase?.kind !== 'gameOver'}
        <button type="button" class="btn btn-sm btn-ghost" onclick={onRestart}>New game</button>
      {/if}
    </footer>
  </div>

  {#if drawer && (!forced || finished)}
    <PixelModal title={drawer === 'settlers' ? 'Settlers' : 'Captain’s desk'} icon={drawer === 'settlers' ? 'crown' : 'book'} onClose={() => drawer = null}>
      {#if drawer === 'settlers'}<PlayerRail {view} activeId={finished ? '' : active?.id ?? ''} {highlightedPlayerId} onHighlight={togglePlayerHighlight} />
      {:else}
        <div class="ledger">
          <EventLog {view} />
          {#if view.bank}<BankInventory bank={view.bank} devCardsRemaining={view.devCardsRemaining} />{/if}
          <BuildCosts />
        </div>
      {/if}
      {#if !finished}{@render pauseControl()}{/if}
    </PixelModal>
  {/if}

  {#if tradeOpen && !forced && !view.trade}
    <PixelModal title="Trade harbor" eyebrow="Exchange resources" icon="ship" wide onClose={() => tradeOpen = false}>
      {#if session.turnDeadline != null}<TurnClock deadline={session.turnDeadline} />{/if}
      <TradePanel {view} error={session.error}
        onMaritimeTrade={(give, receive) => session.send({ type: 'maritimeTrade', give, receive })}
        onOfferTrade={(offer, request) => session.send({ type: 'offerTrade', offer, request })} />
      {@render pauseControl()}
    </PixelModal>
  {/if}

  {#if discardAmount && view.me}
    <DiscardModal amount={discardAmount} resources={view.me.resources} error={session.error} controls={pauseControl}
      onDiscard={(resources) => session.send({ type: 'discard', resources })} />
  {/if}

  {#if stealTargets.length > 0}
    <PixelModal title="Choose a player to rob" eyebrow="Robber · steal" icon="robber">
      <p class="muted">Take one random resource from a settler next to this tile.</p>
      {#if session.error}<p role="alert" class="text-[var(--danger)]">{session.error}</p>{/if}
      <div class="targets">
        {#each stealTargets as targetId (targetId)}
          {@const target = view.players.find((player) => player.id === targetId)}
          <PixelButton icon={tableAvatar(target?.color)} onclick={() => session.send({ type: 'steal', targetPlayerId: targetId })}>
            {target?.name ?? targetId}<span class="muted">{target?.resourceCount ?? 0} cards</span>
          </PixelButton>
        {/each}
      </div>
      {@render pauseControl()}
    </PixelModal>
  {/if}

  {#if devModal && !forced}
    <DevCardModal mode={devModal} onConfirm={onDevConfirm} onCancel={() => devModal = null} controls={pauseControl} />
  {/if}

  {#if pause?.paused}
    <PauseDialog {pause} phaseLabel={pausedStep} {connectionLabel} error={session.error}
      onResume={(vote) => session.setPauseVote(false, vote)} />
  {/if}

  {#if finished}
    {#key view.gameId}
      <GameOverModal {view} open={!reviewing} onViewBoard={reviewBoard} {onRestart} restartLabel={roomCode ? session.restartLabel : 'Play again'}
        canRestart={session.canRestart !== false} {onDownloadReplay} {onLeave} />
    {/key}
  {/if}
{/if}

<style>
  .table-shell { max-width: 1760px; padding: 0 24px; margin: 0 auto; }
  .header-icons { display: flex; align-items: center; gap: 6px; }
  .table-tags { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .spectator-chip { display: inline-flex; align-items: center; gap: 4px; }
  .table-tags .paused { color: var(--px-coral); border-color: var(--px-clay); }
  .dialog-pause { display: flex; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); }
  .review-bar {
    position: sticky; top: 6px; z-index: calc(var(--z-controls) + 1); margin-bottom: 12px;
    display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 6px 10px;
    border: 2px solid var(--px-ink); background: var(--panel-2); box-shadow: inset 0 0 0 1px var(--px-wood), var(--shadow-2);
  }
  .review-summary { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .review-summary > div { min-width: 0; }
  .review-summary strong, .review-summary span { display: block; line-height: 1.3; overflow-wrap: anywhere; }
  .review-summary span { color: var(--muted); font-size: var(--small); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .review-bar :global(.btn) { flex: none; }
  .notice { display: flex; align-items: center; gap: 8px; padding: 8px 12px; margin-bottom: 12px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 3px 0 0 var(--px-gold); color: var(--px-gold); font-weight: 650; }
  .error { color: var(--danger); box-shadow: inset 3px 0 0 var(--px-red); animation: pixel-shake .24s steps(4, end); }
  .table-grid { display: grid; grid-template-columns: minmax(184px, 232px) minmax(0, 1fr) minmax(180px, 252px); gap: 18px; align-items: start; }
  .center, .ledger { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; }
  .ledger h2 { min-height: 24px; padding: 0 0 4px 4px; }
  .chart-heading { min-height: 56px; display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; gap: 8px; }
  .chart-title { display: grid; gap: 6px; color: var(--px-gold); }
  .chart-title :global(.pixel-word) { height: 11px; }
  .chart-title span { color: var(--faint); font: 700 10px var(--font-label); letter-spacing: .14em; }
  .roll-display { display: flex; align-items: center; gap: 8px; padding: 4px 6px 4px 8px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft); }
  .roll-display > span { color: var(--px-gold); font: 850 17px var(--font-label); min-width: 26px; text-align: center; }
  .turn-toast-region { display: flex; justify-content: center; max-width: 720px; margin: 0 auto 14px; }
  .turn-toast-region.in-header { min-width: 0; max-width: 560px; margin: 0; }
  .turn-strip {
    display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 7px 16px 7px 12px;
    color: var(--px-ink); background: var(--px-paper); border: 2px solid var(--px-ink);
    box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-bark), 0 6px 0 2px #070e12;
    font-size: var(--small); font-weight: 700; line-height: 1.35;
    animation: toast-in var(--dur-3) var(--step-4) both;
  }
  .turn-strip.mine { box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-gold), 0 6px 0 2px #070e12; }
  @keyframes toast-in { from { opacity: 0; translate: 0 -12px; } }
  .in-header .turn-strip {
    min-height: 40px; gap: 8px; padding: 4px 12px 4px 8px; font-size: 13px; line-height: 1.25;
    box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-bark), 0 4px 0 2px #070e12;
  }
  .in-header .turn-strip.mine { box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-gold), 0 4px 0 2px #070e12; }
  .in-header .turn-strip.robber-step { box-shadow: inset 0 2px 0 #f3b48f; }
  .in-header .turn-strip :global(.pixel-sprite) { flex: none; }
  .in-header .turn-tag { white-space: nowrap; }
  .in-header .turn-message { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .turn-tag { flex: none; padding: 2px 6px; color: var(--px-ivory); background: var(--px-bark); font: 800 .8em/1.3 var(--font-label); letter-spacing: .08em; text-transform: uppercase; }
  .robber-step { background: var(--px-coral); box-shadow: inset 0 2px 0 #f3b48f; }
  .robber-step .turn-tag { background: var(--px-red); }
  .map-stage { position: relative; }
  /* With the action bar and hand gone after the game, let the map take the freed height. */
  @media (min-width: 601px) {
    .review-stage :global(.board-svg) { height: clamp(358px, calc(100svh / var(--interface-zoom) - 272px), 1200px); }
  }
  .dev-notices { position: absolute; bottom: 42px; left: 12px; z-index: var(--z-controls); pointer-events: none; }
  .dev-notice { display: flex; align-items: center; gap: 8px; padding: 4px 10px; animation: dev-reveal .22s steps(4, end) both; }
  @keyframes dev-reveal { from { opacity: 0; translate: 0 7px; } }
  :global([data-motion='reduced']) .dev-notice { animation: none; }
  @media (prefers-reduced-motion: reduce) { .dev-notice { animation: none; } }
  .trade-popup {
    position: absolute;
    z-index: var(--z-controls);
    top: 12px;
    right: 12px;
    width: min(244px, calc(100% - 24px));
    max-height: calc(100% - 68px);
    overflow: auto;
    padding: 10px;
  }
  .table-stamp { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 14px; padding: 10px 6px; color: var(--px-gold); background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft); font: 700 var(--fs-label) var(--font-label); letter-spacing: .12em; }
  .port-note { display: flex; align-items: center; gap: 10px; padding: 10px 12px; color: var(--muted); font-size: var(--small); border: 2px dashed var(--line-soft); }
  .port-note b { color: var(--px-gold); }
  .port-note p { line-height: 1.4; }
  .targets { display: grid; gap: 6px; margin-top: 12px; }
  .targets :global(.btn) { justify-content: flex-start; }
  .targets span { margin-left: auto; }
  .drawers { display: none; }
  .spectator-settlers { display: none; }
  footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 18px; padding: 12px 0 16px; border-top: 2px solid var(--line-soft); color: var(--faint); font: 700 10px var(--font-label); letter-spacing: .12em; }
  footer .btn { margin-left: auto; font-family: var(--font-body); letter-spacing: .01em; color: var(--muted); }
  .touch-hint { display: none; }
  @media (pointer: coarse), (max-width: 560px) {
    .mouse-hint { display: none; }
    .touch-hint { display: inline; }
  }
  @media (max-width: 1040px) {
    .table-shell { max-width: 860px; }
    .table-grid { display: block; }
    .desktop-rail { display: none; }
    .drawers { display: flex; }
    .drawers :global(.btn) { flex: 1; }
    .spectator-settlers { display: block; margin-top: 12px; }
  }
  @media (max-width: 670px) {
    .table-shell :global(.top-bar nav .btn .pixel-sprite) { display: none; }
    .turn-toast-region:not(.in-header) { display: block; max-width: none; }
    .turn-strip { min-height: 36px; gap: 8px; padding: 5px 10px 5px 8px; font-size: 13px; line-height: 1.3; box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-bark), 0 4px 0 2px #070e12; }
    .turn-strip.mine { box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 0 0 1px var(--px-wood), 0 0 0 2px var(--px-gold), 0 4px 0 2px #070e12; }
    .turn-strip.robber-step { box-shadow: inset 0 2px 0 #f3b48f; }
    .turn-strip :global(.pixel-sprite) { flex: none; }
    .turn-tag { white-space: nowrap; }
  }
  @media (max-width: 560px) {
    .table-shell { padding: 0 10px; }
    .review-bar { padding-inline: 7px; }
    .review-bar :global(.btn) { padding-inline: 7px; }
    .turn-tag { white-space: nowrap; max-width: 100px; overflow: hidden; text-overflow: ellipsis; }
  }
</style>
