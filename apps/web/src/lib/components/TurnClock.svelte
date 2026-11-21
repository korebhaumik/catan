<script lang="ts">
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';

  let { deadline, frozenMs }: { deadline: number; frozenMs?: never } | { deadline?: never; frozenMs: number } = $props();
  let remaining = $state(0);
  const minutes = $derived(Math.floor(remaining / 60));
  const seconds = $derived(String(remaining % 60).padStart(2, '0'));

  $effect(() => {
    const end = deadline;
    if (end === undefined) {
      remaining = Math.ceil((frozenMs ?? 0) / 1000);
      return;
    }
    const tick = () => { remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000)); };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  });
</script>

<span class="clock" class:frozen={frozenMs !== undefined} class:low={frozenMs === undefined && remaining <= 10}
  role="timer" aria-label="Time left this turn">
  {#if frozenMs === undefined}<PixelSprite name="hourglass" scale={1} />{/if}
  {minutes}:{seconds}
</span>

<style>
  .clock { display: inline-flex; align-items: center; gap: 4px; color: var(--px-gold); font: 750 12px var(--font-label); }
  .clock.low { color: var(--danger); }
  .clock.frozen { font-size: 1.5em; line-height: 1; font-variant-numeric: tabular-nums; }
</style>
