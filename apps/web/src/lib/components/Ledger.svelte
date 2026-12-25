<script lang="ts">
  import { LARGEST_ARMY_MINIMUM, LONGEST_ROAD_MINIMUM, longestRoadLength, type GameView, type PlayerId } from '@catan/game-engine';
  import Delta from '$lib/effects/Delta.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import { awardRace } from './awardRace';

  // The viewer's own standing: score, award races, robber risk and pieces left.
  let { view }: { view: GameView } = $props();

  const player = $derived(view.players.find((item) => item.id === view.viewerId));
  /** The current holder of an award, measured the same way the viewer is. */
  function holderOf(id: PlayerId | null, value: (id: PlayerId) => number) {
    if (!id) return null;
    return { name: view.players.find((item) => item.id === id)?.name ?? 'Someone', value: value(id), isViewer: id === view.viewerId };
  }
  const roadLength = (id: PlayerId) => longestRoadLength(view, id);
  const knights = (id: PlayerId) => view.players.find((item) => item.id === id)?.knightsPlayed ?? 0;
  const roadRace = $derived(awardRace(roadLength(view.viewerId ?? ''), holderOf(view.awards.longestRoad, roadLength), LONGEST_ROAD_MINIMUM));
  const armyRace = $derived(awardRace(knights(view.viewerId ?? ''), holderOf(view.awards.largestArmy, knights), LARGEST_ARMY_MINIMUM));
  const handSize = $derived(player?.resourceCount ?? 0);
  const goals = $derived([
    { label: 'Longest road', art: 'longestRoad', risk: false, guard: false, ...roadRace },
    { label: 'Largest army', art: 'army', risk: false, guard: false, ...armyRace },
    {
      label: 'Robber guard', art: 'robber', held: false, risk: handSize > view.config.discardLimit, guard: true,
      mine: handSize, target: view.config.discardLimit,
      note: handSize > view.config.discardLimit
        ? `Lose ${Math.floor(handSize / 2)} on a 7`
        : `${view.config.discardLimit - handSize} spare`,
    },
  ] as const);
</script>

{#if view.me && player}
  <section class="ledger plate" aria-label="Your standing">
    <div class="score">
      <PixelSprite name="crown" scale={1.6} />
      <strong>{view.me.totalVictoryPoints} / {view.config.victoryPoints}</strong> <span>VP</span>
      <Delta value={view.me.totalVictoryPoints} />
    </div>
    <div class="goals" role="group" aria-label="Award races">
      {#each goals as goal (goal.label)}
        <div class="goal" class:held={goal.held} class:risk={goal.risk} class:guard={goal.guard} title={`${goal.label}: ${goal.note}`}>
          <span class="goal-icon"><PixelSprite name={goal.art} scale={1.1} /></span>
          <span class="goal-line"><strong>{goal.label}</strong><small>{goal.note}</small></span>
          <span class="goal-count">{goal.mine}<span>/{goal.target}</span></span>
          <span class="meter" aria-hidden="true">{#each Array.from({ length: goal.target }, (_, i) => i) as i (i)}<i class:filled={i < goal.mine}></i>{/each}</span>
        </div>
      {/each}
    </div>
    <div class="pieces" role="group" aria-label="Pieces remaining" style={pieceStyle(player.color)}>
      <span title="Roads remaining"><PixelSprite name="road" scale={1.2} label="Roads remaining" />{player.roadsLeft}</span>
      <span title="Settlements remaining"><PixelSprite name="settlement" scale={1.2} label="Settlements remaining" />{player.settlementsLeft}</span>
      <span title="Cities remaining"><PixelSprite name="city" scale={1.1} label="Cities remaining" />{player.citiesLeft}</span>
    </div>
  </section>
{/if}

<style>
  .ledger { display: grid; gap: 9px; padding: 10px 12px; }
  .score { position: relative; display: flex; align-items: center; gap: 8px; color: var(--px-gold); font-family: var(--font-label); }
  .score :global(.delta) { left: 74px; bottom: 70%; }
  .score strong { font-size: 1.45em; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .score span, .pieces { color: var(--muted); font: 700 11px var(--font-label); }
  .pieces, .pieces span { display: flex; align-items: center; gap: 6px; }
  .pieces { justify-content: space-between; padding-top: 8px; border-top: 2px solid var(--line-soft); }
  .goals { display: grid; gap: 8px; min-width: 0; }
  .goal { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; grid-template-areas: 'icon line count' 'icon meter count'; align-items: center; gap: 3px 8px; }
  .goal-icon { grid-area: icon; display: grid; place-items: center; }
  .goal-line { grid-area: line; display: flex; align-items: baseline; gap: 7px; min-width: 0; white-space: nowrap; }
  .goal-line strong { flex: none; font: 800 11.5px/1.25 var(--font-body); }
  .goal-line small { overflow: hidden; color: var(--faint); font: 600 10px/1.25 var(--font-body); text-overflow: ellipsis; }
  .goal-count { grid-area: count; color: var(--px-gold); font: 800 13px var(--font-label); font-variant-numeric: tabular-nums; }
  .goal-count span { color: var(--faint); font-size: 10.5px; }
  .meter { grid-area: meter; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 2px; height: 5px; }
  .meter i { background: var(--panel-3); }
  .meter i.filled { background: var(--accent); }
  .goal.held .goal-line small { color: var(--px-gold); }
  .goal.risk .meter i.filled { background: var(--danger); }
  .goal.risk :is(small, .goal-count, .goal-count span) { color: var(--danger); }
  .goal.risk .goal-icon { animation: pixel-shake .8s steps(4, end) 2; }
  /* Narrow screens keep one line: score, pieces left, and how close the hand is to a discard. */
  @media (max-width: 1040px) {
    .ledger { display: flex; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 5px 10px; }
    .pieces { order: 2; gap: 10px; padding: 0; border: 0; }
    .pieces span { gap: 3px; }
    .goals { order: 3; }
    .goal:not(.guard), .goal-line, .meter { display: none; }
    .goal { display: flex; }
    .score strong { font-size: 1.15em; }
  }
</style>
