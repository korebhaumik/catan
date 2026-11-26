<script lang="ts">
  import type { GameView, MatchStats } from '@catan/game-engine';
  import { playerMarks } from '$lib/ui/presentation';

  let { stats, players, kind }: { stats: MatchStats; players: GameView['players']; kind: 'dice' | 'vp' } = $props();
  const diceTotal = $derived(stats.dice.reduce((sum, count) => sum + count, 0));
  const rolls = $derived(stats.dice.map((count, index) => ({
    sum: index + 2, count, expected: diceTotal * (6 - Math.abs(index - 5)) / 36,
  })));
  const diceMax = $derived(Math.max(1, ...rolls.flatMap(({ count, expected }) => [count, expected])));
  const diceTicks = $derived([...new Set([0, Math.floor(diceMax / 2), Math.ceil(diceMax)])]);
  const vpMax = $derived(Math.max(2, ...stats.progression.map(({ scores }) => Math.max(...Object.values(scores)))));
  const lastTurn = $derived(stats.progression.at(-1)?.turn ?? 0);
  const dash = ['', '8 3', '2 3', '10 3 2 3', '6 4', '1 3'];
  const chartX = (turn: number) => lastTurn > 0 ? 38 + turn / lastTurn * 390 : 38;
  const chartY = (vp: number) => 146 - (vp / vpMax) * 116;
  const turnTicks = $derived([...new Set(Array.from({ length: 5 }, (_, index) => Math.round(lastTurn * index / 4)))]);
  const vpTicks = $derived([...new Set(Array.from({ length: 5 }, (_, index) => Math.round(vpMax * index / 4)))]);
  let showScores = $state(false);
</script>

{#if kind === 'dice'}
  <figure>
    <figcaption><strong>{diceTotal} {diceTotal === 1 ? 'roll' : 'rolls'}</strong>
      <span class="key"><i></i> Actual <b></b> Expected</span>
    </figcaption>
    <svg viewBox="0 0 456 180" role="img" aria-label="Dice totals from 2 to 12. Gold bars show actual counts and the teal line shows the expected count for two fair dice.">
      {#each diceTicks as count (count)}
        {@const y = 146 - count / Math.ceil(diceMax) * 112}
        <path class="axis" d={`M30 ${y}H432`} />
        <text x="26" y={y + 4} text-anchor="end">{count}</text>
      {/each}
      {#each rolls as row, index (row.sum)}
        {@const height = row.count / Math.ceil(diceMax) * 112}
        <rect class="bar" x={30 + index * 36} y={146 - height} width="22" {height}>
          <title>{row.sum}: {row.count} rolled, {row.expected.toFixed(1)} expected</title>
        </rect>
        <text x={41 + index * 36} y="164" text-anchor="middle">{row.sum}</text>
      {/each}
      <polyline class="expected" points={rolls.map((row, index) => `${41 + index * 36},${146 - row.expected / Math.ceil(diceMax) * 112}`).join(' ')} />
    </svg>
  </figure>
  <div class="roll-counts" aria-label="Dice counts by total">
    {#each rolls as row (row.sum)}
      <div><strong>{row.sum}</strong><span>{row.count}</span><small title="Expected count">{row.expected.toFixed(1)} exp.</small></div>
    {/each}
  </div>
{:else}
  <figure>
    <figcaption><strong>Victory points by turn</strong></figcaption>
    <svg viewBox="0 0 456 180" role="img" aria-label="Each player's victory points at the end of setup and each turn. Turn zero is setup.">
      {#each vpTicks as vp (vp)}
        <path class="axis" d={`M38 ${chartY(vp)}H428`} />
        <text x="30" y={chartY(vp) + 4} text-anchor="end">{vp}</text>
      {/each}
      {#each turnTicks as turn (turn)}
        <text x={chartX(turn)} y="164" text-anchor="middle">{turn}</text>
      {/each}
      <text class="axis-title" x="30" y="18" text-anchor="end">VP</text>
      <text class="axis-title" x="233" y="178" text-anchor="middle">Turn</text>
      {#each stats.awards as award (award)}
        <line class="award" x1={chartX(award.turn)} x2={chartX(award.turn)} y1="23" y2="146">
          <title>Turn {award.turn} · {award.message}</title>
        </line>
      {/each}
      {#each players as player, index (player.id)}
        <g style:--series={`var(--player-${player.color})`}>
          <polyline class="series" stroke-dasharray={dash[index]}
            points={stats.progression.map(({ turn, scores }) => `${chartX(turn)},${chartY(scores[player.id] ?? 0)}`).join(' ')} />
          <circle class="endpoint" cx={chartX(lastTurn)} cy={chartY(stats.players[player.id]?.vp.total ?? 0)} r="3">
            <title>{player.name} · {stats.players[player.id]?.vp.total ?? 0} VP</title>
          </circle>
        </g>
      {/each}
    </svg>
    <ul class="legend">
      {#each players as player, index (player.id)}
        <li style:--series={`var(--player-${player.color})`}>
          <svg viewBox="0 0 24 8" aria-hidden="true"><path class="series" d="M0 4H24" stroke-dasharray={dash[index]} /></svg>
          <span>{playerMarks[player.color]} {player.name}</span>
        </li>
      {/each}
    </ul>
  </figure>
  {#if stats.awards.length}
    <details><summary>Award changes ({stats.awards.length})</summary>
      <ul class="award-list">
        {#each stats.awards as award}<li>Turn {award.turn} · {award.message}</li>{/each}
      </ul>
    </details>
  {/if}
  <details ontoggle={(event) => showScores = event.currentTarget.open}>
    <summary>Scores by turn</summary>
    {#if showScores}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for the score history) -->
      <div class="table-scroll" tabindex="0" role="region" aria-label="Victory point history">
        <table>
          <thead><tr><th scope="col">Turn</th>{#each players as player (player.id)}<th scope="col">{player.name}</th>{/each}</tr></thead>
          <tbody>{#each stats.progression as row}<tr>
            <th scope="row">{row.turn || 'Setup'}</th>
            {#each players as player (player.id)}<td>{row.scores[player.id]}</td>{/each}
          </tr>{/each}</tbody>
        </table>
      </div>
    {/if}
  </details>
{/if}

<style>
  figure { margin: 0; padding: 12px; border: 1px solid var(--line); background: var(--px-ink); }
  figcaption { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; }
  .key { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: var(--small); }
  .key i, .key b { width: 12px; height: 9px; background: var(--px-gold); }
  .key b { height: 2px; margin-left: 8px; background: var(--px-foam); }
  figure > svg { display: block; width: 100%; max-height: 270px; }
  text { fill: var(--muted); font: 700 9.5px var(--font-label); }
  .axis-title { fill: var(--faint); }
  .axis { stroke: var(--line); }
  .bar { fill: var(--px-gold); }
  .expected, .series { fill: none; stroke-width: 2.5; stroke-linejoin: round; }
  .expected { stroke: var(--px-foam); }
  .series { stroke: var(--series); }
  .endpoint { fill: var(--series); stroke: var(--px-ink); }
  .award { stroke: var(--px-tan); stroke-dasharray: 2 4; opacity: .7; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 12px; color: var(--text); font-size: var(--small); }
  .legend li { display: inline-flex; align-items: center; gap: 5px; overflow-wrap: anywhere; }
  .legend svg { width: 22px; flex: none; }
  .roll-counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(58px, 1fr)); gap: 4px; }
  .roll-counts div { display: grid; justify-items: center; padding: 4px 2px; background: var(--panel-2); }
  .roll-counts strong { color: var(--px-gold); }
  .roll-counts small { color: var(--muted); font-size: .8em; }
  details { border: 1px solid var(--line); padding: 7px 10px; font-size: var(--small); }
  summary { color: var(--px-gold); font-weight: 750; }
  .award-list { display: grid; gap: 4px; margin-top: 8px; }
  .table-scroll { overflow: auto; max-height: 220px; }
  table { width: 100%; margin-top: 6px; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 4px 8px; border-bottom: 1px solid var(--line); text-align: right; }
  thead { background: var(--panel); position: sticky; top: 0; }
  @media (max-width: 600px) {
    text { font-size: 16px; }
    table { table-layout: fixed; font-size: clamp(.625rem, 3vw, var(--small)); }
    th, td { padding-inline: 2px; }
    thead th { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    td { overflow-wrap: anywhere; }
  }
</style>
