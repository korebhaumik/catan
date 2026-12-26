<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { canOfferToActiveBot, RESOURCES, timedStep } from '@catan/game-engine';
  import type { DevCardInstance, EdgeId, GameEvent, HexId, PlayerId, Resource, VertexId } from '@catan/game-engine';
  import type { GameSession } from '$lib/game/session';
  import Board from '$lib/board/Board.svelte';
  import { NO_INSETS, type Insets } from '$lib/board/viewport';
  import DevReveal, { type DevNotice } from '$lib/effects/DevReveal.svelte';
  import DiceToss, { type Toss } from '$lib/effects/DiceToss.svelte';
  import FlightLayer from '$lib/effects/FlightLayer.svelte';
  import { FlightDeck, locate } from '$lib/effects/flightDeck.svelte';
  import { DICE_SETTLE_MS, planFlights } from '$lib/effects/flights';
  import Splash from '$lib/effects/Splash.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import SettingsButton from '$lib/ui/SettingsButton.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';
  import { developmentFromEvent, tableAvatar, type AwardNotice } from '$lib/ui/presentation';
  import { getSettings, prefersReducedMotion } from '$lib/ui/settings.svelte';
  import { playCue, stopEffects } from '$lib/audio/mixer';
  import { playGameCues } from '$lib/audio/gameCues';
  import ActionBar from './ActionBar.svelte';
  import BankInventory from './BankInventory.svelte';
  import BuildCosts from './BuildCosts.svelte';
  import Dice from './Dice.svelte';
  import Ledger from './Ledger.svelte';
  import PlayerRail from './PlayerRail.svelte';
  import PlayerStrip from './PlayerStrip.svelte';
  import Hand from './Hand.svelte';
  import TradePanel from './TradePanel.svelte';
  import TradeTray from './TradeTray.svelte';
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
  // Kept here because the tray leaves the screen during the robber.
  let hiddenTrades = $state.raw<string[]>([]);
  let deskOpen = $state(true);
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
  const clockStep = $derived(phase ? timedStep(phase) : null);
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

  // The map sits under everything. Measure the gap the floating UI leaves and frame the island inside it.
  let table = $state<HTMLElement>();
  let stage = $state<HTMLElement>();
  let insets = $state.raw<Insets>(NO_INSETS);
  $effect(() => {
    if (!table || !stage || typeof ResizeObserver === 'undefined') return;
    const shell = table, free = stage;
    const measure = () => {
      const outer = shell.getBoundingClientRect(), inner = free.getBoundingClientRect();
      const zoom = outer.width / (shell.offsetWidth || 1) || 1;
      // The board already keeps open water around the harbors, so the UI may overlap its outer edge.
      const slack = 18;
      const side = Math.max(0, Math.max(inner.left - outer.left, outer.right - inner.right) / zoom - slack);
      insets = {
        top: Math.max(0, (inner.top - outer.top) / zoom - slack), right: side,
        bottom: Math.max(0, (outer.bottom - inner.bottom) / zoom - slack), left: side,
      };
    };
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    observer.observe(free);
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
    if (!forced) return;
    tradeOpen = false;
    drawer = null;
  });
  // Sending an offer closes the harbor; a rejected one leaves it open with the error.
  // An offer that ends must not close a draft of the next one.
  let ownTrades: string[] = [];
  $effect(() => {
    const ids = view?.trades.filter((trade) => trade.proposer === view.viewerId).map(({ id }) => id) ?? [];
    if (ids.some((id) => !ownTrades.includes(id))) tradeOpen = false;
    ownTrades = ids;
  });

  let seenGame: string | undefined;
  let seenSeq = 0;
  let lastSnapshot: typeof view = null;
  let audioResync = false;
  let rolling = $state(false);
  let rollKey = $state(0);
  let production = $state<GameEvent | null>(null);
  let built = $state<GameEvent | null>(null);
  let devNotice = $state<DevNotice | null>(null);
  let toss = $state.raw<Toss | null>(null);
  let splash = $state<{ kind: 'turn' | 'robber'; key: number } | null>(null);
  let effects = $state<HTMLElement>();
  const deck = new FlightDeck();
  const incomingFor = (playerId: PlayerId) => playerId === view?.viewerId
    ? RESOURCES.reduce((sum, resource) => sum + deck.incoming(resource), 0) : deck.incomingFor(playerId);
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
  let tossTimer: ReturnType<typeof setTimeout>;
  let splashTimer: ReturnType<typeof setTimeout>;
  let robberTimer: ReturnType<typeof setTimeout>;
  let robberWalking = $state(false);
  let wasMyTurn = false;

  function clearEffects() {
    for (const timer of [rollTimer, harvestTimer, smokeTimer, devNoticeTimer, tossTimer, splashTimer, robberTimer]) clearTimeout(timer);
    deck.clear();
    robberWalking = false;
    rolling = false;
    production = null;
    built = null;
    devNotice = null;
    toss = null;
    splash = null;
  }

  function announce(kind: 'turn' | 'robber', key: number, delay = 0) {
    clearTimeout(splashTimer);
    splashTimer = setTimeout(() => {
      // A quick player may already have dealt with the robber.
      if (kind === 'robber' && phase?.kind !== 'robber' && phase?.kind !== 'discard') return;
      splash = { kind, key };
      splashTimer = setTimeout(() => splash = null, 1500);
    }, delay);
  }

  function tossDice(seq: number, dice: [number, number], roller: PlayerId | undefined) {
    if (!effects || !stage) return;
    const layer = effects.getBoundingClientRect(), free = stage.getBoundingClientRect();
    const zoom = layer.width / (effects.offsetWidth || 1) || 1;
    const to = { x: (free.x + free.width / 2 - layer.x) / zoom, y: (free.y + free.height * .42 - layer.y) / zoom };
    toss = { seq, dice, from: locate(`player:${roller}`, effects) ?? to, to, settled: false };
  }

  $effect(() => {
    const snapshot = view;
    if (!snapshot) return;
    const { gameId, seq, log, viewerId } = snapshot;
    const connected = !connectionLabel;
    const reduced = prefersReducedMotion(settings);
    const yours = myTurn && !finished;
    untrack(() => {
      if (!connected) {
        if (!audioResync) stopEffects();
        audioResync = true;
        awardNotices = [];
      }
      const playLive = connected && !audioResync;
      // The first new snapshot after a reconnect can contain several turns of history.
      if (connected && snapshot !== lastSnapshot) audioResync = false;
      const before = lastSnapshot;
      lastSnapshot = snapshot;
      const turnArrived = yours && !wasMyTurn;
      wasMyTurn = yours;
      if (seenGame !== gameId) {
        if (seenGame) stopEffects();
        seenGame = gameId;
        seenSeq = seq;
        clearEffects();
        awardNotices = [];
        highlightedPlayerId = null;
        if (seq === 0 && playLive) playCue('launch');
        return;
      }
      if (seq <= seenSeq) return;
      const events = log.filter((event) => event.seq > seenSeq);
      seenSeq = seq;
      const animate = playLive && !reduced;
      if (animate && before && effects) deck.launch(planFlights(events, before, snapshot), effects);
      if (animate && turnArrived) announce('turn', seq);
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
          const player = snapshot.players.find(({ id }) => id === recent.event.playerId);
          devNotice = { type: recent.type, bought: recent.event.type === 'devCardBought', seq: recent.event.seq,
            name: player?.name ?? 'A settler', mine: player?.id === viewerId, color: player?.color ?? 'red' };
          devNoticeTimer = setTimeout(() => devNotice = null, 2800);
        }
      }
      const roll = events.findLast((event) => event.type === 'diceRolled');
      if (roll) {
        const harvest = events.findLast((event) => event.type === 'resourcesProduced' && event.seq > roll.seq) ?? null;
        clearTimeout(rollTimer);
        clearTimeout(harvestTimer);
        clearTimeout(tossTimer);
        production = null;
        toss = null;
        const settle = () => {
          rolling = false;
          rollKey = roll.seq;
          production = harvest;
          harvestTimer = setTimeout(() => production = null, 1300);
          if (!toss) return;
          toss = { ...toss, settled: true };
          tossTimer = setTimeout(() => toss = null, 1100);
          if (roll.data?.total === 7) announce('robber', roll.seq, 1000);
        };
        if (reduced) settle();
        else {
          rolling = true;
          if (playLive && roll.data?.dice) tossDice(roll.seq, roll.data.dice as [number, number], roll.playerId);
          rollTimer = setTimeout(settle, DICE_SETTLE_MS);
        }
      }
      if (animate && events.some((event) => event.type === 'robberMoved')) {
        clearTimeout(robberTimer);
        robberWalking = true;
        robberTimer = setTimeout(() => robberWalking = false, 850);
      }
      const placement = events.findLast((event) => ['setupSettlementPlaced', 'setupRoadPlaced', 'roadBuilt', 'settlementBuilt', 'cityBuilt'].includes(event.type));
      if (placement) {
        clearTimeout(smokeTimer);
        built = placement;
        smokeTimer = setTimeout(() => built = null, 1800);
      }
    });
  });

  $effect(() => () => {
    clearEffects();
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

{#snippet newGame()}
  {#if session.canRestart !== false && !finished}
    <button type="button" class="btn btn-sm btn-ghost" onclick={onRestart}>New game</button>
  {/if}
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
  <div class="table" class:spectating class:finished bind:this={table} style={pieceStyle(active?.color ?? 'red')}>
    {#if !finished}
      <!-- The rim of the table takes the colour of whoever is playing. -->
      {#key active?.id}<div class="rim" class:mine={myTurn} aria-hidden="true"></div>{/key}
    {/if}

    <header class="top">
      <div class="lead">
        <a href="/" class="brand" aria-label="Catan home">
          <span class="crest plate"><PixelSprite name="ship" scale={1.6} /></span><PixelWord text="CATAN" />
        </a>
        <div class="table-tags">
          {#if roomCode}<span class="chip">Room {roomCode}</span>{:else}<span class="table-name" aria-hidden="true"><PixelWord text="CATAN" /></span>{/if}
          {#if spectating}<span class="chip spectator-chip"><PixelIcon name="eye" size={14} /> <span>Spectating</span></span>{/if}
          <span class="chip chip-accent" class:paused><i class="chip-dot"></i>{paused ? 'Paused' : phaseLabel}</span>
        </div>
      </div>

      <div class="now">
        <div class="turn-toast-region" aria-live="polite">
          {#key guidance}
            <div class="turn-strip" class:robber-step={moveRobber} class:mine={myTurn && !finished}>
              <span class="turn-face"><PixelSprite name={finished ? 'compass' : moveRobber ? 'robber' : tableAvatar(active?.color)} scale={finished || moveRobber ? 1.8 : 2} /></span>
              <span class="turn-copy">
                {#if !finished}<span class="turn-tag">{moveRobber ? 'Robber' : myTurn ? 'Your turn' : active?.name ?? 'Table'}</span>{/if}
                <span class="turn-message">{guidance}</span>
              </span>
            </div>
          {/key}
        </div>
        {#if !finished}
          <div class="roll-display plate">
            <Dice dice={view.lastDice} {rolling} {rollKey} />
            <span class="roll-total">{view.lastDice && !rolling ? view.lastDice[0] + view.lastDice[1] : '–'}</span>
            {#if session.turnDeadline != null}<TurnClock step={clockStep} deadline={session.turnDeadline} />{/if}
          </div>
        {/if}
      </div>

      <nav class="header-icons" aria-label="Table navigation">
        {#if phase?.kind !== 'gameOver' && (pauseVote || !roomCode)}
          <PauseButton iconOnly {paused} vote={pauseVote} disabled={!!connectionLabel} onVote={(vote) => session.setPauseVote(true, vote)} />
        {/if}
        {#if onLeave}
          <PixelButton class="btn-icon" aria-label="Leave room" title="Leave room" onclick={onLeave}><PixelIcon name="leave" /></PixelButton>
        {:else}
          <a class="btn btn-icon" href="/" aria-label="Home" title="Home"><PixelIcon name="home" /></a>
        {/if}
        <SettingsButton iconOnly />
      </nav>
    </header>

    <main inert={paused}>
      <h1 class="sr-only">Island map</h1>
      {#key view.gameId}
        <Board {view} mode={finished ? 'idle' : mode} {onVertex} {onEdge} {onHex} {insets}
          production={finished ? null : production} built={finished ? null : built} {highlightedPlayerId} />
      {/key}

      <div class="stage" bind:this={stage}>
        {#if connectionLabel && !paused}
          <p class="notice plate" role="status">{connectionLabel}</p>
        {/if}
        {#if session.error && !paused}
          {#key session.error}<p class="notice error plate" role="alert">{session.error}</p>{/key}
        {/if}
      </div>

      <div class="left">
        <aside class="settlers" aria-label="Settlers">
          <PlayerRail {view} activeId={finished ? '' : active?.id ?? ''} {highlightedPlayerId} onHighlight={togglePlayerHighlight} incoming={incomingFor} />
          <div class="table-stamp">
            <span>FIRST TO {view.config.victoryPoints} VP</span>
            {@render newGame()}
          </div>
        </aside>
        {#if !finished && !spectating}{#key view.gameId}<Ledger {view} />{/key}{/if}
      </div>

      <nav class="narrow-bar" aria-label="Table panels">
        <PlayerStrip {view} activeId={finished ? '' : active?.id ?? ''} onOpen={() => drawer = 'settlers'} incoming={incomingFor} />
        <PixelButton class="btn-icon" aria-label="Log & build costs" title="Log & build costs" data-anchor="bank" onclick={() => drawer = 'journal'}><PixelSprite name="book" scale={1.5} /></PixelButton>
      </nav>

      <div class="right">
        <aside class="desk" aria-label="Island journal">
          <button type="button" class="desk-toggle plate" data-anchor="bank" aria-expanded={deskOpen} onclick={() => deskOpen = !deskOpen}>
            <PixelSprite name="book" scale={1.3} /> Captain’s desk <span class="chevron" aria-hidden="true"></span>
          </button>
          {#if deskOpen}
            <EventLog {view} />
            {#if view.bank}<BankInventory bank={view.bank} devCardsRemaining={view.devCardsRemaining} />{/if}
          {/if}
        </aside>
        {#if view.trades.length && !forced}
          <TradeTray {view} bind:hidden={hiddenTrades}
            onRespond={(offerId, accept, choice) => session.send({ type: 'respondTrade', offerId, accept, ...(choice ? { choice } : {}) })}
            onConfirm={(offerId, partnerId, choice) => session.send({ type: 'confirmTrade', offerId, partnerId, ...(choice ? { choice } : {}) })}
            onCancel={(offerId) => session.send({ type: 'cancelTrade', offerId })} />
        {/if}
      </div>

      {#if !finished && !spectating}
        <div class="dock">
          {#key view.gameId}<Hand {view} onPlay={onPlayDevCard} incoming={(resource) => deck.incoming(resource)} incomingDevCards={deck.incomingDevCards()} {forced} />{/key}
          <ActionBar {view} {mode}
            onRoll={() => session.send({ type: 'rollDice' })}
            onEndTurn={() => session.send({ type: 'endTurn' })}
            onBuild={(kind) => mode = mode === kind ? 'idle' : kind}
            onBuyDev={() => session.send({ type: 'buyDevCard' })}
            onTrade={() => tradeOpen = true} />
        </div>
      {/if}
    </main>

    {#if reviewing}
      <div class="review-bar plate" bind:this={resultsControl}>
        <div class="review-summary">
          <PixelSprite name="compass" scale={1.4} />
          <div><strong>Board review</strong>{#if reviewWinner}<span>{reviewWinner.name} won</span>{/if}</div>
        </div>
        <PixelButton primary icon="crown" onclick={() => { reviewedGame = null; }}>Show Results</PixelButton>
      </div>
    {/if}

    <div class="dev-notices" role="status">
      {#if devNotice && !finished}{#key devNotice.seq}<DevReveal notice={devNotice} />{/key}{/if}
    </div>
    <div class="effects" aria-hidden="true" bind:this={effects}>
      {#if splash && !finished}{#key splash.key}<Splash kind={splash.kind} color={active?.color ?? 'red'} />{/key}{/if}
      <FlightLayer flights={deck.live} />
      {#if toss}{#key toss.seq}<DiceToss {toss} />{/key}{/if}
    </div>
  </div>

  {#if drawer && (!forced || finished)}
    <PixelModal title={drawer === 'settlers' ? 'Settlers' : 'Captain’s desk'} icon={drawer === 'settlers' ? 'crown' : 'book'} onClose={() => drawer = null}>
      {#if drawer === 'settlers'}<PlayerRail {view} activeId={finished ? '' : active?.id ?? ''} {highlightedPlayerId} onHighlight={togglePlayerHighlight} />
      {:else}
        <div class="journal-drawer">
          <EventLog {view} />
          {#if view.bank}<BankInventory bank={view.bank} devCardsRemaining={view.devCardsRemaining} />{/if}
          <BuildCosts />
          {@render newGame()}
        </div>
      {/if}
      {#if !finished}{@render pauseControl()}{/if}
    </PixelModal>
  {/if}

  {#if tradeOpen && !forced}
    <PixelModal title="Trade harbor" icon="ship" onClose={() => tradeOpen = false}>
      {#snippet actions()}
        {#if session.turnDeadline != null}<TurnClock step={clockStep} deadline={session.turnDeadline} />{/if}
        {#if pauseVote || !roomCode}
          <PauseButton iconOnly {paused} vote={pauseVote} disabled={!!connectionLabel}
            onVote={(vote) => session.setPauseVote(true, vote)} />
        {/if}
      {/snippet}
      <TradePanel {view} error={session.error}
        onMaritimeTrade={(give, receive) => session.send({ type: 'maritimeTrade', give, receive })}
        onOfferTrade={(offer, request, any) => session.send({ type: 'offerTrade', offer, request, ...(any ? { any } : {}) })} />
    </PixelModal>
  {/if}

  <!-- Let the seven land before the discard dialog covers the dice. -->
  {#if discardAmount && view.me && !rolling}
    <DiscardModal amount={discardAmount} resources={view.me.resources} error={session.error} controls={pauseControl}
      onDiscard={(resources) => session.send({ type: 'discard', resources })} />
  {/if}

  <!-- Watch the robber arrive before choosing whom he robs. -->
  {#if stealTargets.length > 0 && !robberWalking}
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
    <PauseDialog step={clockStep} {pause} phaseLabel={pausedStep} {connectionLabel} error={session.error}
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
  .table {
    position: fixed; inset: 0; overflow: hidden; background: var(--px-deep);
    display: grid; gap: 12px 16px; grid-template: 'top top top' auto 'left stage right' minmax(0, 1fr) 'left dock dock' auto / 232px minmax(0, 1fr) 244px;
    padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  /* Its children sit directly on the table grid, over the map. Empty space between them stays draggable. */
  main { display: contents; }
  .top, .stage, .left, .right, .dock, .narrow-bar, .review-bar { position: relative; z-index: var(--z-controls); pointer-events: none; }
  .top > *, .left > :global(*), .right > :global(*), .dock > :global(*), .narrow-bar > :global(*), .review-bar > :global(*), .notice { pointer-events: auto; }

  .rim { position: absolute; inset: 0; z-index: 3; pointer-events: none; box-shadow: inset 0 0 0 4px var(--px-ink), inset 0 0 0 8px var(--px-piece); animation: rim-in 480ms steps(6, end); }
  .rim.mine { box-shadow: inset 0 0 0 4px var(--px-ink), inset 0 0 0 8px var(--px-gold), inset 0 0 70px 0 #f5ce7033; }
  @keyframes rim-in { from { box-shadow: inset 0 0 0 4px var(--px-ink), inset 0 0 0 34px var(--px-piece); } }

  .top { grid-area: top; display: grid; grid-template-columns: minmax(max-content, 1fr) auto minmax(max-content, 1fr); align-items: start; gap: 16px; }
  .lead { justify-self: start; display: flex; align-items: center; gap: 14px; min-height: 48px; }
  .brand { display: flex; align-items: center; gap: 11px; color: var(--px-gold); }
  .brand > :global(.pixel-word) { height: 16px; filter: drop-shadow(0 2px var(--px-ink)); }
  .crest { display: grid; place-items: center; width: 42px; height: 40px; }
  .header-icons { justify-self: end; display: flex; align-items: center; gap: 8px; min-height: 48px; }
  .table-tags { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .spectator-chip { display: inline-flex; align-items: center; gap: 4px; }
  .table-name { display: none; }
  .table-tags .paused { color: var(--px-coral); border-color: var(--px-clay); }

  .now { display: flex; align-items: stretch; gap: 12px; min-width: 0; min-height: 50px; }
  .turn-toast-region { display: flex; min-width: 0; }
  /* Parchment means the table is waiting for you. Dark means someone else is playing. */
  .turn-strip {
    --plate: var(--panel); display: flex; align-items: center; gap: 11px; max-width: 520px; padding: 4px 18px 4px 5px; background: var(--plate);
    box-shadow: inset 0 0 0 1px #ffffff14, inset 0 -3px 0 var(--px-piece), 0 -2px 0 var(--px-ink), 0 2px 0 var(--px-ink), -2px 0 0 var(--px-ink), 2px 0 0 var(--px-ink), 0 7px 0 #07121766;
    font-size: var(--body); font-weight: 700; line-height: 1.25; animation: toast-in var(--dur-3) var(--step-4) both;
  }
  .turn-strip.mine { --plate: var(--px-paper); color: var(--px-ink); box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 -3px 0 var(--px-tan), 0 0 0 2px var(--px-ink), 0 0 0 5px var(--px-gold), 0 10px 0 #07121766; }
  .turn-strip.robber-step { --plate: var(--px-coral); }
  .turn-face { flex: none; display: grid; place-items: center; width: 42px; height: 42px; background: var(--surface-sunk); box-shadow: inset 0 -3px var(--px-piece); }
  .turn-copy { display: grid; gap: 1px; min-width: 0; }
  .turn-tag { font-weight: 850; font-size: 1.08em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .turn-message { font-weight: 600; opacity: .84; }
  @keyframes toast-in { from { opacity: 0; translate: 0 -14px; } }
  .roll-display { flex: none; display: flex; align-items: center; gap: 10px; padding: 0 12px; }
  .roll-total { min-width: 24px; text-align: center; color: var(--px-gold); font: 850 20px var(--font-label); }

  .stage { grid-area: stage; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 12px; }
  .notice { padding: 8px 14px; color: var(--px-gold); font-weight: 650; }
  .error { color: var(--danger); animation: pixel-shake .24s steps(4, end); }

  .left { grid-area: left; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; min-height: 0; }
  .left > .settlers { pointer-events: none; }
  /* Room on the right for the leaning card and its pennant; scrolls only when a tiny window needs it. */
  .settlers { min-height: 0; margin: -6px -44px -8px -8px; padding: 6px 44px 8px 8px; overflow: hidden auto; scrollbar-width: none; }
  .settlers > :global(*) { pointer-events: auto; }
  .table-stamp { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; margin-top: 12px; color: var(--px-ivory); font: 700 var(--fs-label) var(--font-label); letter-spacing: .08em; text-shadow: 0 1px var(--px-ink), 0 0 4px var(--px-deep); }
  .table-stamp .btn { color: var(--muted); }

  .right { grid-area: right; display: flex; flex-direction: column; gap: 16px; min-height: 0; margin-bottom: 78px; }
  .desk { display: flex; flex-direction: column; gap: 9px; min-height: 0; flex: 0 1 auto; --log-height: 200px; }
  .desk > :global(*) { flex: none; }
  .desk > :global(.journal) { flex: 0 1 auto; min-height: 96px; display: flex; flex-direction: column; overflow: hidden; }
  .desk-toggle { display: flex; align-items: center; gap: 9px; padding: 8px 12px; color: var(--px-gold); font-weight: 800; }
  .desk-toggle:hover { --plate: var(--panel-3); }
  .chevron { margin-left: auto; width: 10px; height: 6px; background: currentColor; clip-path: polygon(0 0, 100% 0, 50% 100%); }
  [aria-expanded='false'] .chevron { rotate: -90deg; }

  .dock { grid-area: dock; display: flex; flex-wrap: wrap-reverse; align-items: flex-end; justify-content: space-between; gap: 14px 24px; min-width: 0; }
  /* Spans the side rails too, so it lines up with the map, which is centered on the window. */
  .review-bar { grid-area: dock; grid-column: 1 / -1; justify-self: center; display: flex; justify-content: space-between; align-items: center; gap: 18px; padding: 10px 14px; }
  .review-summary { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .review-summary > div { min-width: 0; }
  .review-summary strong, .review-summary span { display: block; line-height: 1.3; overflow-wrap: anywhere; }
  .review-summary span { color: var(--muted); font-size: var(--small); }
  .review-bar :global(.btn) { flex: none; }

  .effects { position: absolute; inset: 0; z-index: 8; pointer-events: none; overflow: hidden; }
  .dev-notices { position: absolute; z-index: 9; left: 296px; top: 22%; pointer-events: none; }

  .dialog-pause { display: flex; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--line); }
  .journal-drawer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .targets { display: grid; gap: 6px; margin-top: 12px; }
  .targets :global(.btn) { justify-content: flex-start; }
  .targets span { margin-left: auto; }
  .narrow-bar { display: none; }

  /* Laptop windows: draw the table a little smaller, so the hand and actions share one row and the map gets the height.
     Larger interface scales are a reading choice and keep their size. */
  @media (min-width: 1041px) and (max-width: 1360px) { :global([data-scale='compact']) .table { zoom: .9; } }
  @media (min-width: 1041px) and (max-width: 1500px) { :global([data-scale='standard']) .table { zoom: .9; } }

  /* Without the side rails: settlers become a strip, the desk a drawer, and the dock stacks for thumbs. */
  @media (max-width: 1040px) {
    .table {
      gap: 9px; grid-template: 'top' auto 'strip' auto 'stage' minmax(0, 1fr) 'ledger' auto 'dock' auto / minmax(0, 1fr);
      padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
    }
    .top { grid-template-columns: minmax(0, 1fr) auto; gap: 9px 10px; align-items: center; }
    .now { grid-column: 1 / -1; grid-row: 2; justify-content: center; }
    .lead, .header-icons { min-height: 0; }
    /* The ship, the table and its status share one nameplate, underlined in the active settler's color. */
    .lead {
      align-self: stretch; justify-self: start; gap: 0; min-width: 0; background: var(--panel);
      box-shadow: inset 0 0 0 1px #ffffff14, inset 0 -3px 0 var(--px-piece), 0 -2px 0 var(--px-ink), 0 2px 0 var(--px-ink), -2px 0 0 var(--px-ink), 2px 0 0 var(--px-ink), 0 7px 0 #07121766;
    }
    .brand { align-self: stretch; }
    .brand > :global(.pixel-word) { display: none; }
    .crest { height: auto; align-self: stretch; margin-bottom: 3px; background: var(--surface-sunk); box-shadow: none; }
    .table-tags { gap: 5px 8px; min-width: 0; padding: 0 16px 3px 11px; }
    .table-tags .chip { padding: 0; border: 0; background: none; line-height: 1; letter-spacing: .06em; }
    .table-tags .chip-accent { flex-basis: 100%; white-space: nowrap; }
    .table-tags .chip-dot { display: none; }
    .table-name { display: block; flex-basis: 100%; color: var(--px-foam); }
    .table-name > :global(.pixel-word) { display: block; height: 9px; }
    .left { display: contents; }
    .settlers, .desk { display: none; }
    .left > :global(.ledger) { grid-area: ledger; position: relative; z-index: var(--z-controls); justify-self: center; width: 100%; max-width: 640px; }
    .right { grid-area: stage; align-self: end; justify-self: end; width: min(100%, 300px); max-height: 100%; margin-bottom: 0; z-index: calc(var(--z-controls) + 1); }
    .dock { justify-content: center; }
    .narrow-bar { grid-area: strip; display: flex; justify-content: center; align-items: stretch; gap: 10px; }
    .narrow-bar > :global(.strip) { flex: 0 1 560px; }
    .narrow-bar > :global(.btn-icon) { height: auto; }
    .dev-notices { left: 0; right: 0; top: 26%; display: grid; justify-items: center; }
  }
  @media (max-width: 670px) {
    /* Always two lines tall, so the map never shifts when the guidance changes. */
    .now { gap: 8px; min-height: 52px; }
    .turn-toast-region { flex: 1; }
    .turn-strip { flex: 1; min-width: 0; gap: 9px; padding-right: 8px; font-size: 13px; line-height: 1.2; }
    .turn-strip.mine { box-shadow: inset 0 2px 0 var(--px-ivory), inset 0 -3px 0 var(--px-tan), 0 0 0 2px var(--px-ink), 0 0 0 4px var(--px-gold), 0 8px 0 #07121766; }
    .turn-message { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
    .turn-copy { gap: 0; }
    .roll-display { flex-wrap: wrap; justify-content: center; align-content: center; gap: 2px 7px; padding: 0 8px; max-width: 108px; }
    .roll-total { font-size: 17px; min-width: 20px; }
    .dock { display: flex; flex-direction: column-reverse; align-items: stretch; flex-wrap: nowrap; gap: 13px; }
    .review-bar { justify-self: stretch; padding-inline: 8px; }
    .review-bar :global(.btn) { padding-inline: 9px; }
    .header-icons { gap: 6px; }
    .lead { justify-self: stretch; container-type: inline-size; }
    .table-tags .chip-accent { white-space: normal; font-size: min(var(--fs-label), 3.9vw); }
    .table-tags { padding-inline: 10px 6px; }
    .spectator-chip > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
  /* Large text on a narrow phone: the status needs both lines. */
  @container (max-width: 11em) { .table-name { display: none; } }
  /* Landscape phones: one slim row above and one below. */
  @media (max-height: 520px) {
    .top { grid-template-columns: auto minmax(0, 1fr) auto; }
    .now { grid-column: auto; grid-row: auto; min-height: 44px; }
    .turn-face { width: 32px; height: 32px; overflow: hidden; }
    .turn-strip { font-size: 12px; }
    .brand > :global(.pixel-word) { display: none; }
    .dock { flex-direction: row; flex-wrap: nowrap; justify-content: space-between; align-items: flex-end; }
  }
  @media (max-height: 520px) and (max-width: 1040px) {
    .table { grid-template: 'top' auto 'stage' minmax(0, 1fr) 'dock' auto / minmax(0, 1fr); gap: 6px; }
    /* The turn banner shares this row and can be taller than the buttons. */
    .lead { align-self: center; height: 44px; }
    .narrow-bar { grid-area: stage; align-self: start; justify-content: space-between; pointer-events: none; }
    .narrow-bar > :global(*) { align-self: flex-start; }
    .narrow-bar > :global(.btn-icon) { height: 44px; }
    .narrow-bar > :global(.strip) { flex: none; flex-direction: column; }
    .left > :global(.ledger) { display: none; }
  }
</style>
