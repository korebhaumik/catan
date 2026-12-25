<script lang="ts">
  import type { GameView, PlayerId } from '@catan/game-engine';
  import Delta from '$lib/effects/Delta.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import CountDisplay from '$lib/ui/CountDisplay.svelte';
  import PixelTooltip from '$lib/ui/PixelTooltip.svelte';
  import { awardLabels, tableAvatar, playerMarks } from '$lib/ui/presentation';

  let { view, activeId, highlightedPlayerId, onHighlight, incoming = () => 0 }: {
    view: GameView;
    activeId: string;
    highlightedPlayerId: PlayerId | null;
    onHighlight: (playerId: PlayerId) => void;
    /** Cards already owned that are still flying to a player. */
    incoming?: (playerId: PlayerId) => number;
  } = $props();
  const awardTypes = ['longestRoad', 'largestArmy'] as const;
  const discarding = $derived(view.phase.kind === 'discard' ? view.phase.pending : {});
</script>

<div class="rail">
  <h2 class="sr-only">Settlers</h2>
  {#each view.players as player (player.id)}
    {@const mine = player.id === view.viewerId}
    {@const active = player.id === activeId}
    {@const cards = Math.max(0, player.resourceCount - incoming(player.id))}
    {@const vp = view.results?.players[player.id]?.vp.total
      ?? (mine ? view.me?.totalVictoryPoints ?? player.publicVictoryPoints : player.publicVictoryPoints)}
    <div class="seat" class:active style={pieceStyle(player.color)}>
      <article class="settler plate" class:highlighted={player.id === highlightedPlayerId}>
        <div class="portrait" data-anchor={`player:${player.id}`}>
          <PixelSprite name={tableAvatar(player.color)} scale={2.7} />
          <span class="seat-label">{mine ? 'You' : player.isBot ? 'Bot' : player.connected ? (view.viewerId ? 'Rival' : 'Player') : 'Offline'}</span>
        </div>
        <div class="identity">
          <button type="button" class="player-name" aria-label={`Highlight ${player.name} on the map`}
            title={`Highlight ${player.name} on the map`} aria-pressed={player.id === highlightedPlayerId}
            onclick={() => onHighlight(player.id)}>
            <span class="player-mark" aria-hidden="true">{playerMarks[player.color]}</span> {player.name}
          </button>
          <div class="player-counts">
            <span title="Resource cards" role="img" aria-label={`${player.resourceCount} resource cards`}><PixelSprite name="back" scale={1.12} />{cards}</span>
            <span title="Development cards" role="img" aria-label={`${player.devCardCount} development cards`}><PixelSprite name="devBack" scale={1.1} />{player.devCardCount}</span>
            <span title="Knights played" role="img" aria-label={`${player.knightsPlayed} knights played`}><PixelSprite name="knight" scale={1.12} />{player.knightsPlayed}</span>
          </div>
        </div>
        <div class="score" role="img" aria-label={`${vp} victory points`}>
          <CountDisplay value={vp} pixel /><span>VP</span>
          <Delta value={vp} gainOnly />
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
      <Delta value={cards} />
      {#if discarding[player.id]}<span class="flag discard" title="Choosing cards to discard">−{discarding[player.id]}</span>
      {:else if active}<span class="flag" aria-hidden="true"><i></i><i></i><i></i></span>{/if}
    </div>
  {/each}
</div>

<style>
  .rail { display: grid; gap: 10px; align-items: start; }
  .seat { position: relative; min-width: 0; transition: transform var(--dur-3) var(--step-4); }
  .settler { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; align-items: center; gap: 0 9px; padding: 5px 10px 5px 5px; min-width: 0; }
  .settler { box-shadow: inset 4px 0 0 var(--px-piece), var(--plate-edge), var(--plate-drop); }
  /* The table waits for this settler: the card leans out and flies their pennant. */
  .active { transform: translateX(8px); z-index: 1; }
  .active .settler { --plate: color-mix(in srgb, var(--px-piece) 24%, var(--panel)); box-shadow: inset 4px 0 0 var(--px-piece), inset 0 0 0 2px var(--px-gold), var(--plate-edge), var(--plate-drop); }
  .highlighted { outline: 2px solid var(--px-foam); outline-offset: 2px; }
  .portrait { position: relative; display: grid; place-items: center; width: 48px; height: 50px; background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 -3px var(--px-piece); }
  .active .portrait > :global(.pixel-sprite) { animation: pixel-bob 1.2s steps(2, end) infinite; }
  .seat-label { position: absolute; inset: auto 0 0; padding: 1px 0; text-align: center; color: var(--px-ivory); background: #0d171ccc; font: 700 9px/1.2 var(--font-label); letter-spacing: .06em; text-transform: uppercase; }
  .identity { min-width: 0; }
  .player-name { display: block; max-width: 100%; min-height: 24px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; font-weight: 800; line-height: 1.15; }
  .player-name:hover, .player-name[aria-pressed='true'] { color: var(--px-foam); text-decoration: underline; text-underline-offset: 3px; }
  .player-counts { display: flex; gap: 11px; }
  .player-counts span { position: relative; display: flex; align-items: center; gap: 4px; color: var(--muted); font: 700 12px var(--font-label); font-variant-numeric: tabular-nums; }
  /* Card changes pop out beside the seat, over open water. */
  .seat > :global(.delta) { left: calc(100% + 7px); bottom: 0; translate: 0; }
  :global(.pixel-modal) .seat > :global(.delta) { display: none; }
  .score { position: relative; display: grid; min-width: 28px; justify-items: center; gap: 4px; color: var(--px-gold); font: 750 9px var(--font-label); }
  .score :global(.pixel-word) { height: 15px; animation: score-pop .3s steps(3, end); }
  .score :global(.delta) { left: -20px; bottom: 34%; background: var(--px-gold); }
  @keyframes score-pop { 50% { scale: 1.4; } }
  .flag { position: absolute; left: 100%; top: 10px; display: flex; align-items: center; gap: 3px; height: 22px; padding: 0 7px 0 5px; color: var(--px-ink); background: var(--px-gold); clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 50%, 100% 100%, 0 100%); font: 850 12px var(--font-label); animation: raise var(--dur-3) var(--step-4) both; }
  .flag i { width: 3px; height: 3px; background: currentColor; animation: think 1.2s steps(3, end) infinite; }
  .flag i:nth-child(2) { animation-delay: .2s; }
  .flag i:nth-child(3) { animation-delay: .4s; }
  .flag.discard { color: var(--px-ivory); background: var(--px-red); }
  @keyframes raise { from { translate: -14px 0; opacity: 0; } }
  @keyframes think { 40% { translate: 0 -4px; } 80% { translate: 0 0; } }
  .awards { grid-column: 1 / -1; display: grid; gap: 4px; padding-top: 6px; }
  .award-badge { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 26px; padding: 2px 6px; text-align: left; color: var(--px-gold); background: var(--surface-sunk); border: 1px solid var(--px-amber); }
  .award-badge :global(.pixel-sprite) { flex-shrink: 0; }
  .award-name { font: 750 var(--small) var(--font-label); overflow-wrap: anywhere; }
  /* In the drawer the cards stay in line; the gold frame marks the turn. */
  :global(.pixel-modal) .rail { grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 12px; }
  :global(.pixel-modal) .active { transform: none; }
  :global(.pixel-modal) .flag { display: none; }
</style>
