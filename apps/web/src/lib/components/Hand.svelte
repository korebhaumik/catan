<script lang="ts">
  import { LARGEST_ARMY_MINIMUM, LONGEST_ROAD_MINIMUM, RESOURCES, longestRoadLength, type DevCardInstance, type PlayerId, type GameView, type Resource } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { devCards } from '$lib/ui/presentation';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import ResourceCard from './ResourceCard.svelte';
  import DevelopmentArt from './DevelopmentArt.svelte';
  import { awardRace } from './awardRace';

  let { view, onPlay, gains, forced }: {
    view: GameView;
    forced: boolean;
    onPlay: (card: DevCardInstance) => void;
    gains: Partial<Record<Resource, number>>;
  } = $props();

  let devOpen = $state(false);
  $effect(() => { if (forced) devOpen = false; });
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
    { label: 'Longest road', art: 'longestRoad', risk: false, ...roadRace },
    { label: 'Largest army', art: 'army', risk: false, ...armyRace },
    {
      label: 'Robber guard', art: 'robber', held: false, risk: handSize > view.config.discardLimit,
      mine: handSize, target: view.config.discardLimit,
      note: handSize > view.config.discardLimit
        ? `Discard ${Math.floor(handSize / 2)} on a 7`
        : `${view.config.discardLimit - handSize} spare`,
    },
  ] as const);
</script>

{#if view.me && player}
  <section class="hand panel frame-corners rise-in" aria-label="Your hand">
    <div class="hand-body">
      <div class="hand-stack">
        <div class="hand-title">
          <h2 class="pixel-section-title"><PixelWord text="YOUR HAND" /><span class="sr-only">Your hand</span></h2>
          <span class="muted">{player.resourceCount} {player.resourceCount === 1 ? 'card' : 'cards'}</span>
        </div>
        <div class="fan">
          {#each RESOURCES as resource, i (resource)}
            <div class="card-holder" class:empty={view.me.resources[resource] === 0} style:--tilt={`${(i - 2) * 3}deg`} style:--drop={`${Math.abs(i - 2) * 3}px`}>
              <ResourceCard {resource} count={view.me.resources[resource]} />
              {#if gains[resource]}<span class="gain">+{gains[resource]}</span>{/if}
            </div>
          {/each}
        </div>
      </div>
      <div class="goals" aria-label="Award races">
        {#each goals as goal (goal.label)}
          <div class="goal" class:held={goal.held} class:risk={goal.risk} title={`${goal.label}: ${goal.note}`}>
            <span class="goal-icon"><PixelSprite name={goal.art} scale={1.2} /></span>
            <span class="goal-line"><strong>{goal.label}</strong><small>{goal.note}</small></span>
            <span class="goal-count">{goal.mine}<span>/{goal.target}</span></span>
            <span class="meter" aria-hidden="true">{#each Array.from({ length: goal.target }, (_, i) => i) as i (i)}<i class:filled={i < goal.mine}></i>{/each}</span>
          </div>
        {/each}
      </div>
      <div class="inventory">
        <div class="score"><PixelSprite name="crown" scale={1.3} /><strong>{view.me.totalVictoryPoints} / {view.config.victoryPoints}</strong> <span>VP</span></div>
        <div class="pieces" aria-label="Pieces remaining" style={pieceStyle(player.color)}>
          <span title="Roads remaining"><PixelSprite name="road" scale={1.2} label="Roads remaining" />{player.roadsLeft}</span>
          <span title="Settlements remaining"><PixelSprite name="settlement" scale={1.2} label="Settlements remaining" />{player.settlementsLeft}</span>
          <span title="Cities remaining"><PixelSprite name="city" scale={1.2} label="Cities remaining" />{player.citiesLeft}</span>
        </div>
        <PixelButton class="dev-button" icon="devBack" onclick={() => devOpen = true}>Dev cards <span class="dev-count">{view.me.devCards.length}</span></PixelButton>
      </div>
    </div>
  </section>

  {#if devOpen && !forced}
    <PixelModal title="Development cards" eyebrow="Your hand" icon="devBack" wide onClose={() => devOpen = false}>
      {#if view.me.devCards.length === 0}
        <p class="muted">Your development tray is empty. Buy a card when you have wool, grain, and ore.</p>
      {:else}
        <div class="dev-tray">
          {#each view.me.devCards as card (card.id)}
            {@const info = devCards[card.type]}
            <article class="panel parchment dev-card">
              <DevelopmentArt type={card.type} />
              <h3>{info.name}</h3>
              <p>{info.description}</p>
              {#if card.type !== 'victoryPoint'}
                <PixelButton disabled={!card.playable} onclick={() => { devOpen = false; onPlay(card); }}>
                  {card.playable ? 'Play' : 'Unavailable'}
                </PixelButton>
              {/if}
            </article>
          {/each}
        </div>
      {/if}
    </PixelModal>
  {/if}
{/if}

<style>
  .hand { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 12px 16px 16px; }
  .hand-title { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
  .hand-title span { font: 700 10.5px var(--font-label); letter-spacing: .06em; color: var(--faint); }
  .fan { display: flex; gap: 5px; padding: 0 3px 5px; }
  .card-holder { transform: translateY(var(--drop)) rotate(var(--tilt)); position: relative; }
  .card-holder:hover { transform: translateY(-3px); z-index: 1; }
  .gain { position: absolute; top: 5px; right: 0; padding: 2px 4px; background: var(--px-ink); color: var(--px-gold); font: 850 14px var(--font-label); animation: up .85s steps(7, end) both; }
  @keyframes up { to { transform: translateY(-24px); opacity: 0; } }
  .inventory { display: grid; gap: 8px; min-width: 150px; padding: 10px 12px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft); }
  .score, .pieces, .pieces span { display: flex; align-items: center; gap: 6px; }
  .score { color: var(--px-gold); font-family: var(--font-label); }
  .score strong { font-size: 1.15em; font-variant-numeric: tabular-nums; }
  .score span, .pieces { color: var(--muted); font: 700 11px var(--font-label); }
  .pieces { justify-content: space-between; }
  .dev-count { color: var(--px-gold); }
  .dev-tray { display: grid; grid-template-columns: repeat(auto-fit, minmax(126px, 1fr)); gap: 14px; }
  .dev-card { display: flex; flex-direction: column; align-items: center; padding: 10px; text-align: center; }
  .dev-card :global(.btn) { width: 100%; }
  .dev-card h3 { font-weight: 850; padding-top: 4px; }
  .dev-card p { font-size: var(--small); margin: 4px 0 8px; flex: 1; }
  :global([data-motion='reduced']) .gain { display: none; }
  @media (prefers-reduced-motion: reduce) { .gain { display: none; } }
  .goals { display: none; }
  /* Desktop: award races fill the gap between the cards and the stat slab, inside the bar's original height. */
  @media (min-width: 671px) {
    .hand-body { flex: 1; min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: stretch; gap: 18px; }
    .hand-stack { display: flex; flex-direction: column; justify-content: space-between; }
    .hand-title { margin-bottom: 0; }
    .fan { padding-bottom: 4px; }
    .fan :global(.resource-card) { width: 70px; height: 96px; grid-template-rows: 66px auto; }
    /* The tall desktop window shows the whole illustration; the card continues its colour bands above and below. */
    .fan :global(.card-art) { object-fit: contain; }
    .hand-title span { padding: 1px 6px; color: var(--px-gold); background: var(--surface-sunk); border: 2px solid var(--px-ink); }
    .card-holder { transform: translateY(calc(var(--drop) / 2)) rotate(calc(var(--tilt) / 2)); }
    .goals { container: goals / inline-size; display: grid; grid-auto-rows: 1fr; gap: 6px; min-width: 0; padding-left: 18px; border-left: 2px dashed var(--line-soft); }
    .goal {
      display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; grid-template-areas: 'icon line count' 'icon meter count';
      align-items: center; column-gap: 8px; row-gap: 3px; min-width: 0; padding: 3px 8px;
      background: var(--surface-sunk); border: 2px solid var(--px-ink);
    }
    .goal-icon { grid-area: icon; display: grid; place-items: center; }
    .goal-line { grid-area: line; display: flex; align-items: baseline; gap: 8px; min-width: 0; white-space: nowrap; }
    .goal-line strong { flex: none; color: var(--text); font: 800 11.5px/1.25 var(--font-body); }
    .goal-line small { overflow: hidden; color: var(--faint); font: 600 10px/1.25 var(--font-label); text-overflow: ellipsis; }
    .goal-count { grid-area: count; color: var(--px-gold); font: 800 14px var(--font-label); font-variant-numeric: tabular-nums; }
    .goal-count span { color: var(--faint); font-size: 10.5px; }
    .meter { grid-area: meter; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 2px; height: 6px; }
    .meter i { background: var(--panel-3); outline: 1px solid var(--px-ink); }
    .meter i.filled { background: var(--accent); }
    .goal.held { border-color: var(--px-gold); }
    .goal.held .meter i.filled { background: var(--px-gold); }
    .goal.held small { color: var(--px-gold); }
    .goal.risk .meter i.filled { background: var(--danger); }
    .goal.risk small, .goal.risk .goal-count { color: var(--danger); }
  }
  /* Very tight middle column: drop the note and keep label, meter and count. */
  @container goals (max-width: 250px) {
    .goal-line small { display: none; }
  }
  @container goals (max-width: 140px) {
    .goal-line strong { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  }
  /* Phones: an even row of upright cards with corner counts, and a one-line stats strip. */
  @media (max-width: 670px) {
    .hand-body { display: contents; }
    .hand { container: hand / inline-size; flex-direction: column; align-items: stretch; gap: 10px; padding: 10px 10px 12px; }
    .hand-stack { min-width: 0; }
    .hand-title { margin-bottom: 8px; }
    .fan { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); justify-items: center; gap: 6px; padding: 7px 4px 4px 0; }
    .card-holder { width: 100%; max-width: 66px; transform: none; }
    .card-holder:hover { transform: none; }
    .card-holder.empty { opacity: .6; }
    .fan :global(.resource-card) { width: 100%; }
    .fan :global(.card-label) { overflow: hidden; text-align: center; white-space: nowrap; letter-spacing: .02em; }
    .fan :global(.card-count) { top: -7px; right: -5px; bottom: auto; min-width: 18px; padding: 1px 2px; font-size: 10px; }
    .gain { top: -26px; right: auto; left: 50%; translate: -50% 0; font-size: 12px; }
    .inventory { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-width: 0; padding: 6px 6px 6px 10px; }
    .score { gap: 5px; white-space: nowrap; }
    .score strong { font-size: 1.05em; }
    .pieces { gap: 10px; }
    .pieces span { gap: 3px; }
    .inventory :global(.dev-button) { margin-left: auto; min-height: 32px; padding: 3px 9px 5px; font-size: 12px; }
  }
  /* Too narrow for one line: score and pieces share the first row, the dev button spans the second. */
  @container hand (max-width: 340px) {
    .inventory { justify-content: space-between; }
    .inventory :global(.dev-button) { flex: 1 0 100%; margin-left: 0; }
  }
</style>
