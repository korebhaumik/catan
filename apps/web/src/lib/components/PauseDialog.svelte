<script lang="ts">
  import type { TimedStep } from '@catan/game-engine';
  import type { PauseView } from '@catan/protocol';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelIcon from '$lib/ui/PixelIcon.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import SettingsButton from '$lib/ui/SettingsButton.svelte';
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

<PixelModal title="Game paused" class="pause-dialog">
  {#snippet heading(titleId, title)}
    <header>
      <div class="emblem"><PixelIcon name="pause" size={32} /></div>
      <div class="titles">
        <h2 id={titleId}>{title}</h2>
        <p>{phaseLabel}</p>
      </div>
      {#if pause.remainingTurnMs !== null}
        <div class="time">
          <TurnClock {step} frozenMs={pause.remainingTurnMs} />
          <span aria-hidden="true">left</span>
        </div>
      {/if}
    </header>
  {/snippet}

  {#if vote}<div class="resume-vote"><PauseVoteStatus {vote} action="resume" /></div>{/if}
  {#if connectionLabel}<p class="feedback" role="status">{connectionLabel}</p>{/if}
  {#if error}<p class="feedback error" role="alert">{error}</p>{/if}

  <div class="actions">
    <PixelButton class="resume-button" primary={!vote?.voted}
      disabled={!!connectionLabel} onclick={() => onResume(!vote?.voted)}>
      {#if !vote?.voted}<PixelIcon name="play" />{/if}
      {vote ? (vote.voted ? 'Withdraw resume vote' : 'Vote to resume') : 'Resume game'}
    </PixelButton>
    <SettingsButton iconOnly />
  </div>
</PixelModal>

<style>
  :global(dialog.pixel-modal.pause-dialog) { width: min(calc(100% - 32px), 400px); }
  header { display: flex; align-items: center; gap: 14px; }
  .emblem {
    display: grid; place-items: center; flex: none; width: 52px; height: 52px; color: var(--accent);
    background: var(--surface-sunk); border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 1px var(--line-soft);
  }
  .titles { display: grid; gap: 3px; flex: 1; min-width: 0; }
  h2 { font-size: var(--fs-h2); font-weight: 850; line-height: 1.15; }
  .titles p { color: var(--muted); font-size: var(--body); line-height: 1.25; }
  .time { display: grid; justify-items: end; gap: 3px; flex: none; }
  .time > span { color: var(--muted); font-size: var(--small); line-height: 1.25; }
  .resume-vote { margin-top: 18px; padding-top: 14px; border-top: 2px solid var(--line-soft); }
  .feedback { margin-top: 14px; color: var(--muted); font-size: var(--small); }
  .feedback.error { color: var(--danger); }
  .actions { display: flex; gap: 8px; margin-top: 18px; }
  /* Direct children only: the settings window opens inside this row. */
  .actions > :global(.btn) { height: auto; min-height: 48px; }
  .actions > :global(.btn-icon) { width: 48px; }
  .actions > :global(.resume-button) { flex: 1; font-size: var(--body); }
</style>
