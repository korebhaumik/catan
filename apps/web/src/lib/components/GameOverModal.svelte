<script lang="ts">
  import { resourceTotal, type GameView, type MatchPlayerStats } from '@catan/game-engine';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { awardLabels, playerMarks, tableAvatar } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';
  import MatchStatistics, { type StatsSection } from './MatchStatistics.svelte';

  let { view, open, onViewBoard, onRestart, restartLabel = 'Play again', canRestart = true, onDownloadReplay, onLeave }: {
    view: GameView;
    open: boolean;
    onViewBoard: () => void;
    onRestart: () => void;
    restartLabel?: string;
    canRestart?: boolean;
    onDownloadReplay?: (() => void) | null;
    onLeave?: (() => void) | null;
  } = $props();

  const settings = getSettings();
  const overviewId = $props.id();
  const sections: { id: 'overview' | StatsSection; label: string; shortLabel?: string }[] = [
    { id: 'overview', label: 'Overview' }, { id: 'scoring', label: 'Scoring' },
    { id: 'dice', label: 'Dice' }, { id: 'resources', label: 'Resources' },
    { id: 'trades', label: 'Trades & robber', shortLabel: 'Trades' },
    { id: 'development', label: 'Development & builds', shortLabel: 'Builds' },
  ];
  let section = $state<'overview' | StatsSection>('overview');
  const winner = $derived(view.players.find((player) => player.id === view.winnerId));
  const score = (player: GameView['players'][number]) => view.results?.players[player.id]?.vp.total ?? (player.id === view.viewerId
    ? view.me?.totalVictoryPoints ?? player.publicVictoryPoints
    : player.publicVictoryPoints);
  const duration = $derived.by(() => {
    if (view.matchDurationMs === undefined) return null;
    const seconds = Math.floor(view.matchDurationMs / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const rest = seconds % 60;
    return hours ? `${hours}h ${minutes}m ${rest}s` : `${minutes}m ${rest}s`;
  });
  const ranking = $derived([...view.players].sort((a, b) =>
    Number(b.id === view.winnerId) - Number(a.id === view.winnerId) || score(b) - score(a)));
  const winnerScore = $derived(winner ? finalScore(winner) : 0);
  const rollCount = $derived(view.results?.dice.reduce((sum, count) => sum + count, 0));
  const target = $derived(view.config.victoryPoints);
  const viewerWon = $derived(!!view.viewerId && view.viewerId === view.winnerId);
  type Player = GameView['players'][number];
  type Highlight = { label: string; value: string; detail?: string; player?: Player };
  const highlights = $derived.by(() => {
    const items: Highlight[] = [{ label: 'Turns', value: String(view.turnNumber), detail: duration ? `${duration} elapsed` : undefined }];
    const stats = view.results;
    if (!stats || rollCount === undefined) return items;
    const hot = stats.dice.reduce((best, count, index) => count > stats.dice[best]! ? index : best, 0);
    items.push({ label: 'Dice rolls', value: String(rollCount), detail: rollCount ? `Most common: ${hot + 2} (${stats.dice[hot]}×)` : undefined });
    const leader = (measure: (entry: MatchPlayerStats) => number) => {
      let best: { player: Player; count: number } | undefined;
      for (const player of view.players) {
        const entry = stats.players[player.id];
        const count = entry ? measure(entry) : 0;
        if (count > (best?.count ?? 0)) best = { player, count };
      }
      return best;
    };
    const producer = leader((entry) => resourceTotal(entry.gained));
    if (producer) items.push({ label: 'Top producer', value: `${producer.count} cards`, player: producer.player });
    const trader = leader((entry) => entry.trades.players + entry.trades.bank + entry.trades.ports);
    if (trader) items.push({ label: 'Busiest trader', value: `${trader.count} ${trader.count === 1 ? 'trade' : 'trades'}`, player: trader.player });
    return items;
  });
  let content = $state<HTMLElement>();

  function finalScore(player: GameView['players'][number]) {
    const points = score(player);
    return view.results || player.id !== view.winnerId ? points : Math.max(points, view.config.victoryPoints);
  }

  function selectSection(next: typeof section) {
    if (section === next) return;
    section = next;
    if (content) content.scrollTop = 0;
  }
  const flakes = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 37 + 7) % 100, delay: i * -.083, color: ['gold', 'foam', 'coral', 'ivory'][i % 4],
  }));
</script>

<PixelModal title={`${winner?.name ?? 'A settler'} wins`} class="match-results-modal" {open} onClose={onViewBoard}>
  {#snippet heading(titleId, title)}
    <header class="results-heading">
      <div class="victor" style:--victor-color={`var(--player-${winner?.color ?? 'red'})`}>
        <div class="winner-portrait">
          <PixelSprite name={tableAvatar(winner?.color)} scale={2.8} />
          <PixelSprite name="crown" scale={1.4} class="winner-crown" />
        </div>
        <div class="winner-title">
          <span class="eyebrow">{viewerWon ? 'Victory · voyage complete' : 'Voyage complete'}</span>
          <h2 id={titleId}>{title}</h2>
          {#if winner}
            <p class="winner-meta">
              <span class="winner-points"><strong>{winnerScore}</strong> VP</span>
              <span>in {view.turnNumber} {view.turnNumber === 1 ? 'turn' : 'turns'}</span>
            </p>
          {/if}
        </div>
        {#if settings.particles && section === 'overview'}
          <div class="confetti" aria-hidden="true">
            {#each flakes as flake, i (i)}<i style:left={`${flake.x}%`} style:animation-delay={`${flake.delay}s`} style:background={`var(--px-${flake.color})`}></i>{/each}
          </div>
        {/if}
      </div>
      <PixelButton class="board-button" icon="compass" onclick={onViewBoard}>View Board</PixelButton>
    </header>
  {/snippet}
  {#if view.results}
    <nav class="results-nav segmented" aria-label="Results sections">
      {#each sections as item (item.id)}
        <button type="button" aria-label={item.label} aria-pressed={section === item.id} onclick={() => selectSection(item.id)}>
          <span class:long-label={!!item.shortLabel}>{item.label}</span>
          {#if item.shortLabel}<span class="short-label">{item.shortLabel}</span>{/if}
        </button>
      {/each}
    </nav>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard access to the scrollable results) -->
  <div class="results-content" bind:this={content} role="region" aria-label="Results content" tabindex="0">
    {#if section === 'overview' || !view.results}
      <div class="overview">
        <section aria-labelledby={`${overviewId}-standings`}>
          <div class="section-head">
            <h3 id={`${overviewId}-standings`}>Final standings</h3>
            <span class="target">First to {target} VP</span>
          </div>
          <ol class="final-scores">
            {#each ranking as player, index (player.id)}
              {@const points = finalScore(player)}
              {@const entry = view.results?.players[player.id]}
              <li class:winner={player.id === view.winnerId} style:--tint={`var(--player-${player.color})`} style:--delay={`${index * 70}ms`}>
                <span class="rank">{index + 1}</span>
                <span class="avatar"><PixelSprite name={tableAvatar(player.color)} scale={1.5} /></span>
                <span class="who">
                  <span class="name"><strong>{player.name}</strong>{#if player.id === view.viewerId}<span class="you">You</span>{/if}</span>
                  {#if entry?.vp.road || entry?.vp.army}
                    <span class="honours">
                      {#if entry.vp.road}<span title={awardLabels.longestRoad.name}><PixelSprite name={awardLabels.longestRoad.icon} scale={1} /><span class="honour-name">{awardLabels.longestRoad.name}</span></span>{/if}
                      {#if entry.vp.army}<span title={awardLabels.largestArmy.name}><PixelSprite name={awardLabels.largestArmy.icon} scale={1} /><span class="honour-name">{awardLabels.largestArmy.name}</span></span>{/if}
                    </span>
                  {/if}
                </span>
                <span class="meter" aria-hidden="true"><i style:width={`${Math.min(100, points / target * 100)}%`}></i></span>
                <b>{points} VP</b>
              </li>
            {/each}
          </ol>
        </section>
        <dl class="match-summary" aria-label="Match summary">
          {#each highlights as item (item.label)}
            <div>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
              {#if item.player}
                <dd class="detail" style:--tint={`var(--player-${item.player.color})`}><span aria-hidden="true">{playerMarks[item.player.color]}</span> {item.player.name}</dd>
              {:else if item.detail}
                <dd class="detail">{item.detail}</dd>
              {/if}
            </div>
          {/each}
        </dl>
      </div>
    {:else}
      <MatchStatistics {view} stats={view.results} {section} />
    {/if}
    <footer class="controls">
      {#if canRestart}<PixelButton primary icon="ship" onclick={onRestart}>{restartLabel}</PixelButton>{/if}
      {#if onDownloadReplay}<PixelButton icon="book" onclick={onDownloadReplay}>Download replay</PixelButton>{/if}
      {#if onLeave}<PixelButton onclick={onLeave}>Leave room</PixelButton>{:else}<a class="btn btn-ghost" href="/">Home</a>{/if}
    </footer>
  </div>
</PixelModal>

<style>
  :global(.pixel-modal.match-results-modal[open]) {
    display: flex; flex-direction: column; width: min(calc(100% - 28px), 860px);
    --results-top: clamp(12px, 7dvh, 72px);
    max-height: calc(100dvh / var(--interface-zoom, 1) - var(--results-top) - 12px); padding: 0; overflow: hidden;
    /* Anchor to the top so the header stays put while tabs change the height. */
    margin-top: var(--results-top);
  }
  .results-heading {
    display: flex; flex: none; align-items: center; justify-content: space-between; gap: 16px;
    padding: 18px 20px; position: relative; isolation: isolate;
    background:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Cpath fill='%2377aba0' opacity='.08' d='M0 0h2v2H0zM4 4h2v2H4z'/%3E%3C/svg%3E"),
      var(--px-deep);
    border-bottom: 2px solid var(--px-ink); box-shadow: inset 0 -2px 0 var(--px-wood);
  }
  .victor { display: flex; align-items: center; gap: 16px; min-width: 0; }
  .winner-portrait {
    position: relative; display: grid; place-items: center; flex: none; width: 64px; height: 62px;
    border: 2px solid var(--px-ink); background: var(--surface-sunk);
    box-shadow: inset 0 0 0 2px var(--px-gold), inset 0 -6px var(--victor-color), var(--shadow-2);
  }
  .winner-portrait :global(.winner-crown) { position: absolute; top: -8px; right: -9px; }
  .winner-title { display: grid; gap: 3px; min-width: 0; }
  h2 { color: var(--px-ivory); font-size: 1.85em; font-weight: 850; line-height: 1.1; letter-spacing: -.01em; overflow-wrap: anywhere; text-shadow: 0 2px var(--px-ink); }
  .winner-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 6px; color: var(--muted); font-size: var(--small); }
  .winner-points { color: var(--px-gold); font: 750 1em var(--font-label); }
  .winner-points strong { font-size: 1.15em; }
  .results-heading :global(.board-button) { flex: none; z-index: 1; }
  .results-nav { flex: none; margin: 14px 20px 0; }
  .results-nav button { flex: auto; min-height: 38px; text-align: center; }
  .results-nav button:focus-visible, .results-content:focus-visible { outline-offset: -2px; }
  .short-label { display: none; }
  /* Inset by the timber frame's 2px inner edge so scrolled rows pass beneath it. */
  .results-content { overflow-y: auto; overscroll-behavior: contain; min-height: 0; margin: 0 2px 2px; padding: 18px 18px 16px; }
  .overview { display: grid; gap: 18px; }
  .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
  h3 { color: var(--px-gold); font-size: var(--fs-h3); }
  .target { white-space: nowrap; color: var(--faint); font: 700 var(--fs-label) var(--font-label); letter-spacing: .1em; text-transform: uppercase; }
  .final-scores { display: grid; gap: 2px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .final-scores li {
    position: relative; display: grid; grid-template-columns: 1.9em auto minmax(0, 1fr) minmax(72px, 30%) 4.2em;
    align-items: center; gap: 12px; min-height: 52px; padding: 7px 14px 7px 10px; background: var(--panel-2);
    box-shadow: inset 4px 0 var(--tint);
    animation: rise-in var(--dur-3) var(--step-4) var(--delay, 0ms) both;
  }
  .final-scores li.winner { background: var(--panel-3); box-shadow: inset 4px 0 var(--tint), inset 0 0 0 2px var(--px-amber); }
  .final-scores li.winner .rank { background: var(--px-gold); color: var(--px-ink); }
  .rank { display: grid; place-items: center; height: 1.8em; background: var(--surface-sunk); color: var(--muted); font: 800 .88em var(--font-label); }
  .avatar { display: grid; place-items: center; }
  .who { display: grid; gap: 3px; min-width: 0; }
  .name { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .name strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .you {
    flex: none; padding: 2px 5px; border: 1px solid var(--line); color: var(--muted);
    font: 700 var(--fs-label)/1 var(--font-label); letter-spacing: .1em; text-transform: uppercase;
  }
  .honours { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--muted); font-size: var(--small); }
  .honours > span { display: inline-flex; align-items: center; gap: 5px; }
  .meter { height: 8px; border: 1px solid var(--px-ink); background: var(--surface-sunk); }
  .meter i { display: block; height: 100%; background: var(--tint); box-shadow: inset 0 -2px #0003; }
  .final-scores b { color: var(--px-gold); text-align: right; white-space: nowrap; font-family: var(--font-label); font-variant-numeric: tabular-nums; }
  .final-scores li:not(.winner) b { color: var(--text); }
  .match-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
  .match-summary div {
    display: grid; align-content: start; gap: 2px; padding: 10px 12px;
    border: 2px solid var(--px-ink); background: var(--surface-sunk); box-shadow: inset 0 0 0 1px var(--line-soft);
  }
  .match-summary dt { color: var(--faint); font: 700 var(--fs-label) var(--font-label); letter-spacing: .1em; text-transform: uppercase; }
  .match-summary dd { color: var(--px-gold); font: 800 1.25em var(--font-label); font-variant-numeric: tabular-nums; }
  .match-summary dd.detail { overflow: hidden; color: var(--muted); font: 600 var(--small) var(--font-body); text-overflow: ellipsis; white-space: nowrap; }
  .match-summary dd.detail span { color: var(--tint); }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; padding-top: 14px; border-top: 2px solid var(--line-soft); }
  .controls > :global(.btn-primary) { min-width: 160px; }
  .confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: -1; }
  .confetti i { position: absolute; top: -5px; width: 4px; height: 4px; box-shadow: 0 1px 0 var(--px-ink); animation: fall 2.4s steps(18, end) both; }
  @keyframes fall { to { transform: translate(12px, 115px) rotate(180deg); opacity: 0; } }
  @media (max-width: 600px) {
    :global(.pixel-modal.match-results-modal[open]) { --results-top: 12px; margin-top: auto; }
    .results-heading { padding: 10px 12px; gap: 8px; }
    .victor { flex: 1; gap: 10px; }
    .winner-portrait { width: 51px; height: 50px; }
    .winner-title { gap: 1px; }
    .winner-title .eyebrow { display: none; }
    .winner-title h2 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    h2 { font-size: 1.25em; }
    .results-heading :global(.board-button) { padding-inline: 7px; font-size: clamp(.75rem, 3.3vw, var(--small)); }
    .results-nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 10px 10px 0; }
    .results-nav button { padding: 2px; }
    .long-label { display: none; }
    .short-label { display: inline; }
    .results-content { padding: 12px 10px 10px; }
    .overview { gap: 12px; }
    .final-scores li { grid-template-columns: 1.7em auto minmax(0, 1fr) auto; gap: 8px; min-height: 46px; padding: 6px 10px 8px 8px; }
    .meter { position: absolute; right: 0; bottom: 0; left: 4px; height: 3px; border: 0; background: transparent; }
    .honour-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .name { gap: 6px; }
    .who { grid-template-columns: minmax(0, auto) auto; align-items: center; gap: 6px; justify-content: start; }
    .match-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .match-summary div { padding: 7px 9px; }
    .match-summary dd { font-size: 1.05em; }
  }
  @media (max-width: 360px) {
    .results-heading { padding-inline: 8px; gap: 6px; }
    .victor { gap: 6px; }
    .winner-portrait { width: 36px; height: 38px; }
    .winner-portrait :global(.pixel-sprite:not(.winner-crown)) { width: 30px; height: 30px; }
    .results-heading :global(.board-button .pixel-sprite) { display: none; }
    .you, .target { display: none; }
  }
  @media (max-height: 480px) {
    :global(.pixel-modal.match-results-modal[open]) { --results-top: 12px; margin-top: auto; }
    .results-heading { padding-block: 6px; }
    .results-nav button { min-height: 34px; }
  }
</style>
