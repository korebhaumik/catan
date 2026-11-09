<script lang="ts">
  import type { GameView } from '@catan/game-engine';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { tableAvatar } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';

  let { view, onRestart, restartLabel = 'Play again', canRestart = true, onDownloadReplay, onLeave }: {
    view: GameView;
    onRestart: () => void;
    restartLabel?: string;
    canRestart?: boolean;
    onDownloadReplay?: (() => void) | null;
    onLeave?: (() => void) | null;
  } = $props();

  const settings = getSettings();
  const viewerSeat = $derived(view.players.find((player) => player.id === view.viewerId)?.seat);
  const winner = $derived(view.players.find((player) => player.id === view.winnerId));
  const score = (player: GameView['players'][number]) => player.id === view.viewerId
    ? view.me?.totalVictoryPoints ?? player.publicVictoryPoints
    : player.publicVictoryPoints;
  const ranking = $derived([...view.players].sort((a, b) =>
    Number(b.id === view.winnerId) - Number(a.id === view.winnerId) || score(b) - score(a)));
  const podium = $derived([ranking[1], ranking[0], ranking[2]].filter(Boolean));
  const flakes = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 37 + 7) % 100, delay: i * -.083, color: ['gold', 'foam', 'coral', 'ivory'][i % 4],
  }));
</script>

<PixelModal title={`${winner?.name ?? 'A settler'} wins`} eyebrow="Voyage complete" icon="crown" wide>
  <p class="muted">Reached {view.config.victoryPoints} victory points in {view.turnNumber} turns.</p>
  <div class="podium">
    {#each podium as player (player.id)}
      {@const rank = ranking.indexOf(player) + 1}
      <div class="place" data-rank={rank} style:--tint={`var(--player-${player.color})`}>
        <div class="champion">{#if rank === 1}<PixelSprite name="crown" scale={2.2} />{/if}</div>
        <PixelSprite name={tableAvatar(player.seat, viewerSeat, settings.portrait)} scale={3.3} />
        <div class="step"><b>{rank}</b><span>{player.name}</span></div>
      </div>
    {/each}
    {#if settings.particles}
      <div class="confetti" aria-hidden="true">
        {#each flakes as flake, i (i)}<i style:left={`${flake.x}%`} style:animation-delay={`${flake.delay}s`} style:background={`var(--px-${flake.color})`}></i>{/each}
      </div>
    {/if}
  </div>
  <ol class="final-scores">
    {#each ranking as player (player.id)}
      <li><strong>{player.name}</strong><span>{player.knightsPlayed} knights</span>
        <b>{player.id === view.winnerId ? Math.max(score(player), view.config.victoryPoints) : score(player)} VP</b></li>
    {/each}
  </ol>
  <div class="controls">
    {#if canRestart}<PixelButton primary icon="ship" onclick={onRestart}>{restartLabel}</PixelButton>{/if}
    {#if onDownloadReplay}<PixelButton icon="book" onclick={onDownloadReplay}>Download replay</PixelButton>{/if}
    {#if onLeave}<PixelButton onclick={onLeave}>Leave room</PixelButton>{:else}<a class="btn" href="/">Lobby</a>{/if}
  </div>
</PixelModal>

<style>
  .podium { display: flex; justify-content: center; align-items: end; gap: 4px; margin: 8px 0 16px; position: relative; overflow: hidden; }
  .place { width: min(31%, 130px); text-align: center; }
  .champion { height: 28px; }
  .step { display: grid; padding: 8px 4px; background: var(--tint); color: var(--px-ink); box-shadow: inset 3px 3px #ffffff66, inset -4px -4px #17232a66; border: 2px solid var(--px-ink); overflow-wrap: anywhere; }
  .step b { font: 900 1.35em var(--font-label); }
  .place[data-rank='1'] .step { padding-top: 24px; }
  .place[data-rank='2'] .step { padding-top: 14px; }
  .place span { font-weight: 850; }
  .final-scores { display: grid; gap: 4px; }
  li { display: grid; grid-template-columns: 1fr auto auto; align-items: center; gap: 10px; padding: 5px 8px; background: var(--panel-2); }
  li span { color: var(--muted); }
  li b { color: var(--px-gold); }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  .confetti { position: absolute; inset: 0; pointer-events: none; }
  .confetti i { position: absolute; top: -5px; width: 5px; height: 5px; animation: fall 2.4s steps(18, end) 3; }
  @keyframes fall { to { transform: translate(12px, 190px) rotate(180deg); } }
</style>
