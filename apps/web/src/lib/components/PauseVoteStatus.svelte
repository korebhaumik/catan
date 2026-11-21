<script lang="ts">
  import type { PauseView } from '@catan/protocol';

  let { vote, action }: { vote: NonNullable<PauseView['vote']>; action: 'pause' | 'resume' } = $props();
</script>

<div class="vote-status" role="status" aria-atomic="true">
  <div class="vote-label">
    <strong>{vote.count} of {vote.required} votes to {action}</strong>
    {#if vote.voted}<span class="recorded">Your vote is in</span>{/if}
  </div>
  <div class="segments" aria-hidden="true">
    {#each Array(vote.required) as _, index (index)}
      <span class:filled={index < vote.count}></span>
    {/each}
  </div>
</div>

<style>
  .vote-status { display: grid; gap: 6px; }
  .vote-label { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 2px 12px; font-size: var(--small); }
  .vote-label strong { font-weight: 800; }
  .recorded { color: var(--accent-2); }
  .segments { display: flex; gap: 4px; }
  .segments span { flex: 1; height: 8px; border: 1px solid var(--line); background: var(--px-ink); }
  .segments .filled { border-color: var(--px-gold); background: var(--px-gold); box-shadow: inset 0 -2px var(--px-amber); }
</style>
