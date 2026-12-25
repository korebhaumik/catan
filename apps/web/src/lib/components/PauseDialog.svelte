<script lang="ts">
  import type { TimedStep } from '@catan/game-engine';
  import type { PauseView } from '@catan/protocol';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PauseVoteStatus from './PauseVoteStatus.svelte';
  import TurnClock from './TurnClock.svelte';

  let { pause, step, phaseLabel, connectionLabel, error, onResume }: {
    pause: PauseView;
    step: TimedStep | null;
    phaseLabel: string;
    connectionLabel: string | null;
    error: string | null;
    onResume: (vote: boolean) => void;
  } = $props();

  const vote = $derived(pause.vote);
</script>

<PixelModal title="Game paused">
  {#snippet heading(titleId, title)}
    <header class="pause-heading">
      <div class="emblem" aria-hidden="true"><PixelSprite name="pause" scale={4} /></div>
      <h2 id={titleId}>{title}</h2>
    </header>
  {/snippet}

  <div class="pause-details">
    <div class="phase">
      <span class="detail-label">Current step</span>
      <strong>{phaseLabel}</strong>
    </div>
    {#if pause.remainingTurnMs !== null}
      <div class="time">
        <span class="detail-label" aria-hidden="true">Time left</span>
        <TurnClock {step} frozenMs={pause.remainingTurnMs} />
      </div>
    {/if}
  </div>
  {#if vote}
    <div class="resume-vote">
      <PauseVoteStatus {vote} action="resume" />
    </div>
  {/if}
  {#if connectionLabel}<p class="feedback" role="status">{connectionLabel}</p>{/if}
  {#if error}<p class="feedback error" role="alert">{error}</p>{/if}

  <PixelButton class="resume-button" primary={!vote?.voted}
    disabled={!!connectionLabel} onclick={() => onResume(!vote?.voted)}>
    {#if !vote?.voted}<PixelSprite name="resume" scale={2} />{/if}
    {vote ? (vote.voted ? 'Withdraw resume vote' : 'Vote to resume') : 'Resume game'}
  </PixelButton>
</PixelModal>

<style>
  .pause-heading {
    display: grid; justify-items: center; gap: 12px; padding: 16px 8px 14px;
    border: 2px solid var(--px-ink); text-align: center; box-shadow: inset 0 0 0 1px var(--line-soft);
    background:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Cpath fill='%2377aba0' opacity='.1' d='M0 0h2v2H0zM4 4h2v2H4z'/%3E%3C/svg%3E"),
      var(--px-deep);
  }
  .emblem {
    display: grid; place-items: center; width: 58px; height: 56px;
    background: var(--surface-sunk); border: 2px solid var(--px-ink);
    box-shadow: inset 0 0 0 2px var(--px-amber), var(--shadow-2);
    animation: pixel-pulse 1.6s steps(2, end) infinite;
  }
  h2 { color: var(--px-ivory); font-size: 1.7em; font-weight: 850; line-height: 1.05; }
  .pause-details {
    display: flex; justify-content: space-between; align-items: center; gap: 10px;
    margin-top: 14px; padding: 10px 12px; border: 2px solid var(--px-ink); background: var(--surface-sunk); box-shadow: inset 0 0 0 1px var(--line-soft);
  }
  .phase, .time { display: grid; gap: 3px; }
  .phase strong { font-size: 1em; font-weight: 800; }
  .time { flex: none; justify-items: end; border-left: 1px solid var(--line); padding-left: 12px; }
  .detail-label { color: var(--muted); font: 700 .75em var(--font-label); text-transform: uppercase; letter-spacing: .06em; }
  .resume-vote { margin-top: 12px; padding: 8px 0; }
  .feedback { margin-top: 12px; color: var(--muted); font-size: var(--small); }
  .feedback.error { color: var(--danger); }
  :global(.btn.resume-button) { width: 100%; min-height: 48px; margin-top: 16px; }
  @media (max-height: 520px) {
    .pause-heading { grid-auto-flow: column; justify-content: center; align-items: center; padding: 10px 8px; }
    .emblem { width: 44px; height: 42px; }
  }
</style>
