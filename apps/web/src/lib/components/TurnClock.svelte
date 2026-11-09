<script lang="ts">
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';

  let { deadline }: { deadline: number } = $props();
  let remaining = $state(0);
  const minutes = $derived(Math.floor(remaining / 60));
  const seconds = $derived(String(remaining % 60).padStart(2, '0'));

  $effect(() => {
    const end = deadline;
    const tick = () => { remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000)); };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  });
</script>

<span class="clock" class:low={remaining <= 10} role="timer" aria-label="Time left this turn">
  <PixelSprite name="hourglass" scale={1} />
  {minutes}:{seconds}
</span>

<style>
  .clock { display: inline-flex; align-items: center; gap: 4px; color: var(--px-gold); font: 750 12px var(--font-label); }
  .clock.low { color: var(--danger); }
</style>
