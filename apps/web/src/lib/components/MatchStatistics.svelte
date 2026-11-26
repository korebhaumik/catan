<script lang="ts" module>
  export type StatsSection = 'scoring' | 'dice' | 'resources' | 'trades' | 'development';
</script>

<script lang="ts">
  import { RESOURCES, resourceTotal, type GameView, type MatchPlayerStats, type MatchStats } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { devCards, playerMarks, resourceLabels } from '$lib/ui/presentation';
  import MatchCharts from './MatchCharts.svelte';

  let { view, stats, section }: { view: GameView; stats: MatchStats; section: StatsSection } = $props();
  const players = $derived(view.players);
  const cardTypes = ['knight', 'roadBuilding', 'yearOfPlenty', 'monopoly', 'victoryPoint'] as const;
  const shortCards = ['Knt.', 'RB', 'YoP', 'Mono', 'VP'];
  const sorted = $derived([...players].sort((a, b) => Number(b.id === view.winnerId) - Number(a.id === view.winnerId)
    || (stats.players[b.id]?.vp.total ?? 0) - (stats.players[a.id]?.vp.total ?? 0)));
</script>

{#snippet playerName(player: GameView['players'][number])}
  <span class="player" title={player.name} style:--player-tint={`var(--player-${player.color})`}>
    <span aria-hidden="true">{playerMarks[player.color]}</span> {player.name}
  </span>
{/snippet}

{#snippet table(title: string, columns: [full: string, short: string][], cells: import('svelte').Snippet<[MatchPlayerStats]>)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for wide score tables) -->
  <div class="table-scroll" tabindex="0" role="region" aria-label={title}>
    <table>
      <caption>{title}</caption>
      <thead><tr><th scope="col">Player</th>{#each columns as [full, short]}
        <th scope="col" aria-label={full} title={full}><span class="full-column">{full}</span><span class="short-column" aria-hidden="true">{short}</span></th>
      {/each}</tr></thead>
      <tbody>
        {#each sorted as player (player.id)}
          {@const entry = stats.players[player.id]}
          {#if entry}
            <tr class:winner={player.id === view.winnerId}>
              <th scope="row">{@render playerName(player)}{#if player.id === view.winnerId}<span class="sr-only"> (winner)</span>{/if}</th>
              {@render cells(entry)}
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

{#snippet resourceTable(kind: 'gained' | 'blocked', title: string)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for wide resource tables) -->
  <div class="table-scroll" tabindex="0" role="region" aria-label={title}>
    <table>
      <caption>{title}</caption>
      <thead><tr><th scope="col">Player</th>{#each RESOURCES as resource (resource)}
        <th scope="col" title={resourceLabels[resource]}><span class="resource"><PixelSprite name={resource} scale={1} /><span class="resource-name">{resourceLabels[resource]}</span></span></th>
      {/each}<th scope="col">Total</th></tr></thead>
      <tbody>{#each sorted as player (player.id)}
        {@const entry = stats.players[player.id]?.[kind]}
        {#if entry}<tr><th scope="row">{@render playerName(player)}</th>
          {#each RESOURCES as resource (resource)}<td>{entry[resource]}</td>{/each}
          <td class="total">{resourceTotal(entry)}</td>
        </tr>{/if}
      {/each}</tbody>
    </table>
  </div>
{/snippet}

<section class="stats" aria-label="Match statistics">
  {#if section === 'scoring'}
    {#snippet points(entry: MatchPlayerStats)}
      <td>{entry.vp.settlements}</td><td>{entry.vp.cities}</td><td>{entry.vp.cards}</td>
      <td>{entry.vp.road}</td><td>{entry.vp.army}</td><td class="total">{entry.vp.total}</td>
    {/snippet}
    {@render table('Victory point composition', [['Settlements', 'Set.'], ['Cities', 'City'], ['VP cards', 'Card'], ['Longest Road', 'Road'], ['Largest Army', 'Army'], ['Total VP', 'VP']], points)}
    <MatchCharts {stats} {players} kind="vp" />
  {:else if section === 'dice'}
    <MatchCharts {stats} {players} kind="dice" />
    {#snippet rolls(entry: MatchPlayerStats)}<td>{entry.rolls}</td><td>{entry.sevens}</td>{/snippet}
    {@render table('Rolls by player', [['Total rolls', 'Rolls'], ['7s rolled', '7s']], rolls)}
  {:else if section === 'resources'}
    {@render resourceTable('gained', 'Resources gained')}
    <p class="note">Includes setup, dice production, trades, steals, and card effects.</p>
    {@render resourceTable('blocked', 'Resources blocked by the robber')}
    <p class="note">Counts production on occupied tiles before bank shortages.</p>
    {#snippet transfers(entry: MatchPlayerStats)}
      <td>{entry.stolen}</td><td>{entry.discarded}</td><td>{entry.monopolyGained}</td>
      <td>{entry.monopolyLost ?? '—'}</td><td>{entry.plenty}</td>
    {/snippet}
    {@render table('Robber and card effects', [['Lost to steals', 'Stole'], ['Discarded on 7', 'Drop'], ['Gained by Monopoly', 'M+'], ['Lost to Monopoly', 'M−'], ['Year of Plenty', 'YoP']], transfers)}
    <p class="note mobile-key">Stole = lost to steals · Drop = discarded on 7 · M+/M− = Monopoly gains/losses · YoP = Year of Plenty</p>
    {#if Object.values(stats.players).some((entry) => entry.monopolyLost === null)}
      <p class="note">This match log is missing some per-player Monopoly losses.</p>
    {/if}
  {:else if section === 'trades'}
    {#snippet trades(entry: MatchPlayerStats)}
      <td>{entry.trades.players}</td><td>{entry.trades.bank}</td><td>{entry.trades.ports}</td><td>{entry.robberMoves}</td>
    {/snippet}
    {@render table('Completed trades and robber moves', [['Player trades', 'Peer'], ['Bank trades', 'Bank'], ['Port trades', 'Port'], ['Robber moves', 'Moves']], trades)}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for the targeting matrix) -->
    <div class="table-scroll" tabindex="0" role="region" aria-label="Robber targeting">
      <table>
        <caption>Robber targeting</caption>
        <thead><tr><th scope="col" title="Moved by">Mover</th>{#each players as victim (victim.id)}<th scope="col">{@render playerName(victim)}</th>{/each}</tr></thead>
        <tbody>{#each players as player (player.id)}
          <tr><th scope="row">{@render playerName(player)}</th>
            {#each players as victim (victim.id)}
              {@const target = stats.players[player.id]?.targets[victim.id]}
              <td>{target ? `${target.placements}/${target.stolen}` : '—'}</td>
            {/each}
          </tr>
        {/each}</tbody>
      </table>
    </div>
    <p class="note">Each cell shows tile placements beside that player’s buildings / cards stolen from that player.</p>
  {:else}
    {#snippet pieces(entry: MatchPlayerStats)}
      <td>{entry.built.settlements}</td><td>{entry.built.cities}</td><td>{entry.built.roads}</td><td>{entry.longestRoad}</td><td>{entry.knights}</td>
    {/snippet}
    {@render table('Building and awards', [['Settlements', 'Set.'], ['City upgrades', 'City'], ['Roads', 'Road'], ['Peak road length', 'Peak'], ['Knights played', 'Knt.']], pieces)}
    {#snippet development(entry: MatchPlayerStats)}
      {#each cardTypes as type (type)}
        <td>{type === 'victoryPoint' ? entry.bought[type] : `${entry.bought[type]}/${entry.played[type]}`}</td>
      {/each}
    {/snippet}
    {@render table('Development cards', cardTypes.map((type, index) => [devCards[type].name, shortCards[index]!]), development)}
    <p class="note">Bought / played. VP cards score automatically.</p>
    <p class="note mobile-key">Knt. = Knight · RB = Road Building · YoP = Year of Plenty · Mono = Monopoly</p>
  {/if}
</section>

<style>
  .stats { display: grid; min-width: 0; gap: 10px; }
  .table-scroll { max-width: 100%; overflow: auto; border: 1px solid var(--line); }
  table { width: 100%; border-collapse: collapse; font-size: var(--small); font-variant-numeric: tabular-nums; }
  caption { text-align: left; padding: 8px 10px; color: var(--px-gold); background: var(--px-deep); font-weight: 850; }
  th, td { padding: 7px 9px; text-align: right; border-bottom: 1px solid var(--line); }
  th:first-child { position: sticky; left: 0; background: var(--panel); text-align: left; }
  th { font-weight: 750; }
  thead, tbody tr:nth-child(even) { background: var(--panel-2); }
  thead th:first-child, tbody tr:nth-child(even) th:first-child { background: var(--panel-2); }
  tbody tr:last-child :is(th, td) { border-bottom: 0; }
  .winner th { box-shadow: inset 3px 0 var(--px-gold); }
  .total { color: var(--px-gold); font-weight: 850; }
  .player { white-space: nowrap; }
  .player span { color: var(--player-tint); }
  .resource { display: inline-flex; align-items: center; justify-content: end; gap: 4px; }
  .note { color: var(--muted); font-size: var(--small); }
  .short-column, .mobile-key { display: none; }
  @media (max-width: 600px) {
    table { table-layout: fixed; font-size: clamp(.625rem, 3vw, var(--small)); }
    th, td { padding-inline: 2px; }
    td { overflow-wrap: anywhere; }
    td, th:not(:first-child) { text-align: center; }
    thead th:first-child { width: 25%; }
    thead th { white-space: nowrap; }
    .full-column { display: none; }
    .short-column, .player { display: block; overflow: hidden; text-overflow: ellipsis; }
    .mobile-key { display: block; }
    .resource { display: inline-flex; max-width: 100%; }
    .resource-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
</style>
