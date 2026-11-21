<script lang="ts">
  import type { PauseView } from '@catan/protocol';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';

  let { vote, paused, disabled = false, compact = false, onVote }: {
    vote?: PauseView['vote'];
    paused: boolean;
    disabled?: boolean;
    compact?: boolean;
    onVote: (vote: boolean) => void;
  } = $props();

  const countId = $props.id();
  const voted = $derived(!paused && (vote?.voted ?? false));
  const label = $derived(vote ? (voted ? 'Withdraw pause vote' : 'Vote to pause') : 'Pause game');
</script>

<PixelButton class={voted ? 'pause-button voted' : 'pause-button'} {disabled}
  aria-label={label} aria-describedby={vote && !paused ? countId : undefined} onclick={() => onVote(!voted)}>
  <PixelSprite name="pause" scale={2} />
  <span class:compact>
    <span class="full-label">{label}</span>
    <span class="short-label">{voted ? 'Withdraw' : 'Pause'}</span>
  </span>
  {#if vote && !paused}
    <span class="count" class:started={vote.count > 0} aria-hidden="true">{vote.count}/{vote.required}</span>
  {/if}
</PixelButton>
{#if vote && !paused}
  <span class="sr-only" id={countId} role="status">{vote.count} of {vote.required} votes to pause.</span>
{/if}

<style>
  :global(.btn.pause-button) { background: var(--px-deep); box-shadow: inset 0 2px var(--px-surf), 0 2px var(--px-ink); }
  :global(.btn.pause-button.voted) { box-shadow: inset 0 2px var(--px-amber), 0 2px var(--px-ink); }
  .count {
    flex: none; padding: 2px 4px; color: var(--px-gold); background: var(--px-ink);
    border: 1px solid var(--line); font: 750 .86em/1.05 var(--font-label); font-variant-numeric: tabular-nums;
  }
  .count.started { border-color: var(--px-amber); background: var(--px-bark); }
  .short-label { display: none; }
  @media (max-width: 670px) {
    .compact .full-label { display: none; }
    .compact .short-label { display: inline; }
  }
</style>
