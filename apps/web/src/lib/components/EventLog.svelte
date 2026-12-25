<script lang="ts">
  import { tick } from 'svelte';
  import { RESOURCES, type GameEvent, type GameView, type ResourceMap } from '@catan/game-engine';
  import PixelPanel from '$lib/ui/PixelPanel.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import type { SpriteName } from '$lib/sprites/art';
  import { devCards, developmentFromEvent, resourceLabels } from '$lib/ui/presentation';

  let { view }: { view: GameView } = $props();
  const recent = $derived(view.log.slice(-40));
  let list: HTMLElement;
  let follow = true;

  const icons: Partial<Record<GameEvent['type'], SpriteName>> = {
    diceRolled: 'dice5', resourcesProduced: 'wheat', gameWon: 'crown', robberMoved: 'robber',
    roadBuilt: 'road', setupRoadPlaced: 'road', cityBuilt: 'city', settlementBuilt: 'settlement',
    setupSettlementPlaced: 'settlement', longestRoadChanged: 'longestRoad', largestArmyChanged: 'army',
    tradeOffered: 'monopoly', tradeAccepted: 'monopoly', tradeCompleted: 'monopoly', maritimeTrade: 'ship',
    devCardBought: 'devBack', resourcesDiscarded: 'back', resourceStolen: 'robber', turnStarted: 'hourglass',
  };

  function producedResources(event: GameEvent) {
    if (event.type !== 'resourcesProduced') return [];
    const production = Object.values((event.data?.production ?? {}) as Record<string, Partial<ResourceMap>>);
    return RESOURCES.filter((resource) => production.some((gain) => (gain[resource] ?? 0) > 0));
  }

  $effect(() => {
    void recent;
    if (follow) void tick().then(() => { if (list) list.scrollTop = list.scrollHeight; });
  });
</script>

<PixelPanel parchment class="journal">
  <div class="journal-heading">
    <h2><PixelSprite name="book" scale={1.4} /><PixelWord text="SHIP LOG" /><span class="sr-only">Ship log</span></h2>
    <span>#{view.seq}</span>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (The scroll region must be reachable by keyboard.) -->
  <div class="entries" bind:this={list} role="region" aria-label="Game events" tabindex="0"
    onscroll={() => follow = list.scrollHeight - list.clientHeight - list.scrollTop < 30}>
    <div role="log">
    {#if !recent.length}
      <div class="empty"><PixelSprite name="ship" scale={2.4} /><p>The island awaits its first settlers.</p></div>
    {/if}
    {#each recent as event (event.seq)}
      {@const player = view.players.find((item) => item.id === event.playerId)}
      {@const development = developmentFromEvent(event, view.viewerId)}
      {@const icon = development ? devCards[development].art : icons[event.type]}
      {@const produced = producedResources(event)}
      <div class="entry" class:major={event.type === 'turnStarted'}>
        <span class="entry-icon">
          <PixelSprite name={icon ?? 'sparkle'} scale={1.1} class={icon ? '' : 'journal-sparkle'} />
        </span>
        <span>
          {#if player && event.message.startsWith(player.name)}
            <strong data-player={player.color}>{player.name}</strong>{event.message.slice(player.name.length)}
          {:else}{event.message}{/if}
          {#if produced.length}
            <span class="produced">
              {#each produced as resource (resource)}
                <PixelSprite name={resource} scale={1} label={resourceLabels[resource]} />
              {/each}
            </span>
          {/if}
        </span>
      </div>
    {/each}
    </div>
  </div>
</PixelPanel>

<style>
  :global(.journal) { padding: 10px 12px 12px; }
  .journal-heading, h2 { display: flex; align-items: center; gap: 8px; }
  .journal-heading { justify-content: space-between; color: var(--px-bark); padding-bottom: 6px; border-bottom: 2px solid #51342755; }
  .journal-heading span { padding: 1px 5px; background: #5134271a; font: 750 10px var(--font-label); font-variant-numeric: tabular-nums; }
  .entries { min-height: 0; height: var(--log-height, 232px); overflow: auto; scrollbar-color: var(--px-wood) var(--px-paper); }
  .entry { display: flex; align-items: center; gap: 7px; padding: 6px 0; border-bottom: 1px dashed #51342744; font-size: var(--small); line-height: 1.4; }
  .entry:last-child { border-bottom: 0; animation: ink var(--dur-3) var(--step-4); }
  @keyframes ink { from { opacity: 0; translate: 0 8px; } }
  .major { font-weight: 800; background: #51342714; }
  .entry-icon { display: grid; place-items: center; flex: 0 0 18px; }
  .produced { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 2px; }
  .entry :global(.journal-sparkle) {
    --px-ivory: var(--px-bark);
    --px-gold: var(--px-ink);
  }
  .empty { padding: 22px 4px; text-align: center; color: var(--px-bark); font-size: var(--small); }
  .empty p { margin-top: 7px; }
  strong { font-weight: 850; }
  [data-player='red'] { color: #81332c; } [data-player='blue'] { color: #234d69; }
  [data-player='teal'] { color: #1f5a57; } [data-player='purple'] { color: #65447c; }
  [data-player='white'] { color: #454656; } [data-player='orange'] { color: #7a4225; }
  [data-player='green'] { color: #244d37; } [data-player='brown'] { color: #573a29; }
</style>
