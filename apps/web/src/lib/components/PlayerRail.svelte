<script lang="ts">
  import type { GameView, PlayerId } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import CountDisplay from '$lib/ui/CountDisplay.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import PixelTooltip from '$lib/ui/PixelTooltip.svelte';
  import { awardLabels, tableAvatar, playerMarks } from '$lib/ui/presentation';

  let { view, activeId, highlightedPlayerId, onHighlight }: {
    view: GameView;
    activeId: string;
    highlightedPlayerId: PlayerId | null;
    onHighlight: (playerId: PlayerId) => void;
  } = $props();
  const awardTypes = ['longestRoad', 'largestArmy'] as const;
</script>

<div class="rail">
  <h2 class="pixel-section-title"><PixelSprite name="crown" scale={1} /><PixelWord text="SETTLERS" /><span class="sr-only">Settlers</span></h2>
  {#each view.players as player (player.id)}
    {@const mine = player.id === view.viewerId}
    {@const vp = view.results?.players[player.id]?.vp.total
      ?? (mine ? view.me?.totalVictoryPoints ?? player.publicVictoryPoints : player.publicVictoryPoints)}
    <article class="settler" class:active={player.id === activeId} class:highlighted={player.id === highlightedPlayerId} style={pieceStyle(player.color)}>
      <div class="player-main">
        <div class="portrait"><PixelSprite name={tableAvatar(player.color)} scale={2.5} /></div>
        <div class="identity">
          <button type="button" class="player-name" aria-label={`Highlight ${player.name} on the map`}
            title={`Highlight ${player.name} on the map`} aria-pressed={player.id === highlightedPlayerId}
            onclick={() => onHighlight(player.id)}>
            <span class="player-mark" aria-hidden="true">{playerMarks[player.color]}</span> {player.name}
          </button>
          <span class="seat-label">{mine ? 'You' : player.isBot ? 'Bot' : player.connected ? (view.viewerId ? 'Rival' : 'Player') : 'Offline'}</span>
        </div>
        <div class="score" role="img" aria-label={`${vp} victory points`}>
          <CountDisplay value={vp} pixel /><span>VP</span>
        </div>
      </div>
      <div class="player-counts">
        <span title="Resource cards" aria-label={`${player.resourceCount} resource cards`}><PixelSprite name="back" scale={1.12} />{player.resourceCount}</span>
        <span title="Development cards" aria-label={`${player.devCardCount} development cards`}><PixelSprite name="devBack" scale={1.1} />{player.devCardCount}</span>
        <span title="Knights played" aria-label={`${player.knightsPlayed} knights played`}><PixelSprite name="knight" scale={1.12} />{player.knightsPlayed}</span>
      </div>
      {#if view.awards.longestRoad === player.id || view.awards.largestArmy === player.id}
        <div class="awards" role="group" aria-label={`${player.name}'s awards`}>
          {#each awardTypes as award}
            {#if view.awards[award] === player.id}
              <PixelTooltip text={awardLabels[award].name}>
                {#snippet children(id)}
                  <button type="button" class="award-badge" aria-label={awardLabels[award].name} aria-describedby={id}
                    onclick={(event) => event.currentTarget.focus()}>
                    <PixelSprite name={awardLabels[award].icon} scale={1.2} />
                    <span class="award-name" aria-hidden="true">{awardLabels[award].name}</span>
                  </button>
                {/snippet}
              </PixelTooltip>
            {/if}
          {/each}
        </div>
      {/if}
    </article>
  {/each}
</div>

<style>
  .rail { display: grid; gap: 8px; align-items: start; }
  h2 { padding: 0 0 4px 4px; min-height: 24px; }
  :global(.pixel-modal) h2 { display: none; }
  .settler { background: var(--panel); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft), inset 3px 0 0 var(--px-piece), var(--shadow-1); min-width: 0; position: relative; transition: background-color var(--dur-2) var(--step-2); }
  .settler.active { box-shadow: inset 0 0 0 2px var(--px-gold), inset 5px 0 0 var(--px-piece), var(--shadow-2); background: var(--panel-2); }
  .settler.highlighted { border-color: var(--px-foam); }
  .settler.active::after { content: ''; position: absolute; top: 0; right: 0; width: 7px; height: 7px; background: var(--px-ivory); animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .player-main { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 8px; }
  .portrait { display: grid; place-items: center; height: 46px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 -3px var(--px-piece); }
  .identity { min-width: 0; }
  .player-name { display: block; max-width: 100%; min-height: 26px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; font-weight: 800; line-height: 1.15; text-decoration: underline dotted var(--line); text-underline-offset: 4px; }
  .player-name:is(:hover, [aria-pressed='true']) { color: var(--px-foam); text-decoration-style: solid; }
  .seat-label { font: 700 10px var(--font-label); letter-spacing: .1em; color: var(--faint); text-transform: uppercase; }
  .active .seat-label { color: var(--px-gold); }
  .score { display: grid; min-width: 28px; justify-items: center; gap: 4px; color: var(--px-gold); font: 750 9px var(--font-label); }
  .score :global(.pixel-word) { height: 12px; animation: score-pop .24s steps(3, end); }
  @keyframes score-pop { 50% { scale: 1.3; } }
  .player-counts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; margin: 0 8px 8px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .player-counts span { display: flex; align-items: center; justify-content: center; gap: 5px; padding: 3px 0; background: var(--surface-sunk); font: 700 11.5px var(--font-label); font-variant-numeric: tabular-nums; }
  .awards { display: grid; gap: 4px; padding: 0 8px 8px; }
  .award-badge { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 28px; padding: 3px 6px; text-align: left; color: var(--px-gold); background: var(--surface-sunk); border: 1px solid var(--px-amber); }
  .award-badge :global(.pixel-sprite) { flex-shrink: 0; }
  .award-name { font: 750 var(--small) var(--font-label); overflow-wrap: anywhere; }
  @media (max-width: 1040px) { .rail { grid-template-columns: repeat(2, minmax(0,1fr)); } h2 { grid-column: 1 / -1; } }
  @media (max-width: 560px) { .rail { grid-template-columns: minmax(0, 1fr); } }
</style>
