<script lang="ts">
  import type { GameView, PlayerId } from '@catan/game-engine';
  import Delta from '$lib/effects/Delta.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import { tableAvatar } from '$lib/ui/presentation';

  // Narrow screens: everyone at a glance. Tapping it opens the full settler cards.
  let { view, activeId, onOpen, incoming }: {
    view: GameView;
    activeId: string;
    onOpen: () => void;
    incoming: (playerId: PlayerId) => number;
  } = $props();
</script>

<button type="button" class="strip plate" aria-label="Settlers" onclick={onOpen}>
  {#each view.players as player (player.id)}
    {@const vp = player.id === view.viewerId ? view.me?.totalVictoryPoints ?? player.publicVictoryPoints : player.publicVictoryPoints}
    {@const cards = Math.max(0, player.resourceCount - incoming(player.id))}
    <span class="mini" class:active={player.id === activeId} style={pieceStyle(player.color)} data-anchor={`player:${player.id}`}>
      <span class="face"><PixelSprite name={tableAvatar(player.color)} scale={1.75} /></span>
      <span class="numbers">
        <span class="vp"><PixelSprite name="crown" scale={.75} />{vp}</span>
        <span class="cards"><PixelSprite name="back" scale={.9} />{cards}<Delta value={cards} /></span>
      </span>
    </span>
  {/each}
</button>

<style>
  .strip { display: flex; min-width: 0; color: var(--text); }
  .mini { position: relative; flex: 1 1 0; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; padding: 4px 3px 6px; box-shadow: inset 0 -3px var(--px-piece); }
  .mini + .mini { border-left: 2px solid var(--px-ink); }
  .active { background: color-mix(in srgb, var(--px-piece) 34%, var(--panel)); box-shadow: inset 0 -3px var(--px-piece), inset 0 0 0 2px var(--px-gold); }
  .active .face { animation: pixel-bob 1.2s steps(2, end) infinite; }
  .face { flex: none; line-height: 0; }
  .numbers { display: grid; font: 800 11px/1.25 var(--font-label); font-variant-numeric: tabular-nums; }
  .vp, .cards { position: relative; display: flex; align-items: center; gap: 3px; }
  .vp { color: var(--px-gold); }
  .cards { color: var(--muted); }
  .cards :global(.delta) { bottom: auto; top: 100%; }
  @media (max-width: 400px) { .mini { gap: 3px; } .numbers :global(.pixel-sprite) { display: none; } }
</style>
