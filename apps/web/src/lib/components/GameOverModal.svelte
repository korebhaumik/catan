<script lang="ts">
  import type { GameView } from '@catan/game-engine';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { tableAvatar } from '$lib/ui/presentation';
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
          <span class="pixel-label">Voyage complete</span>
          <h2 id={titleId}>{title}</h2>
        </div>
        {#if winner}<span class="winner-points"><strong>{winnerScore}</strong> VP</span>{/if}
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
    <nav class="results-nav" aria-label="Results sections">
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
          <h3 id={`${overviewId}-standings`}>Final standings</h3>
          <ol class="final-scores">
            {#each ranking as player, index (player.id)}
              <li class:winner={player.id === view.winnerId} style:--tint={`var(--player-${player.color})`}>
                <span class="rank">{index + 1}</span>
                <PixelSprite name={tableAvatar(player.color)} scale={1.5} />
                <strong>{player.name}</strong>
                <b>{finalScore(player)} VP</b>
              </li>
            {/each}
          </ol>
        </section>
        <dl class="match-summary" aria-label="Match summary">
          <div><dt>Turns</dt><dd>{view.turnNumber}</dd></div>
          {#if rollCount !== undefined}<div><dt>Dice rolls</dt><dd>{rollCount}</dd></div>{/if}
          {#if duration}<div><dt>Elapsed</dt><dd>{duration}</dd></div>{/if}
        </dl>
      </div>
    {:else}
      <MatchStatistics {view} stats={view.results} {section} />
    {/if}
    <footer class="controls">
      {#if canRestart}<PixelButton primary icon="ship" onclick={onRestart}>{restartLabel}</PixelButton>{/if}
      {#if onDownloadReplay}<PixelButton icon="book" onclick={onDownloadReplay}>Download replay</PixelButton>{/if}
      {#if onLeave}<PixelButton onclick={onLeave}>Leave room</PixelButton>{:else}<a class="btn" href="/">Lobby</a>{/if}
    </footer>
  </div>
</PixelModal>

<style>
  :global(.pixel-modal.match-results-modal[open]) {
    display: flex; flex-direction: column; width: min(calc(100% - 28px), 860px);
    max-height: calc(100dvh / var(--interface-zoom, 1) - 24px); padding: 0; overflow: hidden;
  }
  .results-heading {
    display: flex; flex: none; align-items: center; justify-content: space-between; gap: 16px;
    padding: 18px 20px; position: relative; isolation: isolate;
    background: radial-gradient(ellipse at 20% 150%, var(--px-surf), transparent 72%),
      linear-gradient(90deg, var(--px-deep), var(--px-ink));
    border-bottom: 1px solid var(--px-surf);
  }
  .victor { display: flex; align-items: center; gap: 15px; min-width: 0; }
  .winner-portrait {
    position: relative; display: grid; place-items: center; flex: none; width: 64px; height: 62px;
    border: 2px solid var(--px-amber); background: var(--px-ink);
    box-shadow: inset 0 -4px var(--victor-color), 0 3px var(--px-ink);
  }
  .winner-portrait :global(.winner-crown) { position: absolute; top: -8px; right: -9px; }
  .winner-title { min-width: 0; }
  .winner-title .pixel-label { font-size: .78em; letter-spacing: .08em; }
  h2 { color: var(--px-ivory); font-size: 1.72em; font-weight: 850; line-height: 1.1; overflow-wrap: anywhere; }
  .winner-points {
    flex: none; padding: 4px 7px;
    font: 750 .85em var(--font-label); border: 1px solid var(--px-amber);
    color: var(--px-gold); background: var(--px-ink);
  }
  .winner-points strong { font-size: 1.1em; }
  .results-heading :global(.board-button) { flex: none; z-index: 1; }
  .results-nav {
    display: flex; gap: 4px; flex: none; padding: 6px 12px 0;
    border-bottom: 1px solid var(--px-surf); background: var(--px-ink);
  }
  .results-nav button {
    flex: auto; min-height: 42px; min-width: 0; padding: 4px 7px;
    color: var(--muted); font-weight: 750; font-size: var(--small);
    border-bottom: 3px solid transparent; text-align: center;
  }
  .results-nav button:is(:hover, [aria-pressed='true']) { color: var(--px-ivory); background: var(--px-deep); }
  .results-nav button[aria-pressed='true'] { border-color: var(--px-gold); color: var(--px-gold); }
  .results-nav button:focus-visible, .results-content:focus-visible { outline-offset: -2px; }
  .short-label { display: none; }
  .results-content { overflow-y: auto; overscroll-behavior: contain; min-height: 0; padding: 18px 20px; }
  .overview { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr); align-items: start; gap: 16px; }
  h3 { margin-bottom: 6px; color: var(--px-gold); font-size: 1.05em; }
  .final-scores { display: grid; gap: 4px; }
  .final-scores li {
    display: grid; grid-template-columns: 1.6em auto minmax(0, 1fr) auto; align-items: center;
    gap: 8px; padding: 6px 9px; background: var(--panel-2); border: 1px solid var(--line);
    box-shadow: inset 3px 0 var(--tint);
  }
  .final-scores li.winner { border-color: var(--px-amber); background: var(--px-deep); }
  .final-scores strong { overflow-wrap: anywhere; }
  .rank { text-align: center; color: var(--muted); font: 750 .88em var(--font-label); }
  .final-scores b { color: var(--px-gold); white-space: nowrap; }
  .match-summary { display: grid; gap: 5px; }
  .match-summary div { padding: 7px 10px; border: 1px solid var(--line); background: var(--px-deep); }
  .match-summary dt { color: var(--muted); font-size: var(--small); }
  .match-summary dd { color: var(--px-gold); font: 800 1.1em var(--font-label); }
  .controls { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line); }
  .confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: -1; }
  .confetti i { position: absolute; top: -5px; width: 4px; height: 4px; animation: fall 2.4s steps(18, end) both; }
  @keyframes fall { to { transform: translate(12px, 115px) rotate(180deg); opacity: 0; } }
  @media (max-width: 600px) {
    .results-heading { padding: 10px 12px; gap: 8px; }
    .victor { flex: 1; gap: 8px; }
    .winner-portrait { width: 51px; height: 50px; }
    .winner-title .pixel-label { display: block; font-size: .65em; }
    .winner-title :is(.pixel-label, h2) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    h2 { font-size: 1.25em; }
    .winner-points { margin-left: auto; padding-inline: 4px; }
    .results-heading :global(.board-button) { padding-inline: 7px; font-size: clamp(.75rem, 3.3vw, var(--small)); }
    .results-nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 2px 8px 0; gap: 2px 4px; }
    .results-nav button { padding: 2px; }
    .long-label { display: none; }
    .short-label { display: inline; }
    .results-content { padding: 12px; }
    .overview { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .match-summary { grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); grid-row: 1; }
    .match-summary div { padding: 5px 6px; }
    .match-summary dd { font-size: .93em; }
  }
  @media (max-width: 360px) {
    .results-heading { padding-inline: 8px; gap: 6px; }
    .victor { gap: 6px; }
    .winner-portrait { width: 36px; height: 38px; }
    .winner-portrait :global(.pixel-sprite:not(.winner-crown)) { width: 30px; height: 30px; }
    .winner-points { font-size: .72em; }
    .results-heading :global(.board-button .pixel-sprite) { display: none; }
  }
  @media (max-height: 480px) {
    .results-heading { padding-block: 6px; }
    .results-nav button { min-height: 34px; }
  }
</style>
