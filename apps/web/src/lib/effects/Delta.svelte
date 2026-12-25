<script lang="ts">
  import { untrack } from 'svelte';

  // A "+2" or "−1" that floats off a number when it changes. Changes that arrive close together add up.
  let { value, gainOnly = false }: { value: number; gainOnly?: boolean } = $props();
  let previous = untrack(() => value);
  let chip = $state<{ id: number; amount: number } | null>(null);
  let nextId = 0;

  $effect(() => {
    const target = value;
    // Cards still in the air are subtracted just after a new view arrives, so compare once the value has settled.
    const timer = setTimeout(() => {
      const change = target - previous;
      previous = target;
      if (!change || (gainOnly && change < 0)) return;
      const merged = chip && Math.sign(chip.amount) === Math.sign(change) ? chip.amount + change : change;
      chip = { id: chip && merged !== change ? chip.id : nextId++, amount: merged };
    });
    return () => clearTimeout(timer);
  });
  $effect(() => {
    if (!chip) return;
    const timer = setTimeout(() => chip = null, 1300);
    return () => clearTimeout(timer);
  });
</script>

{#if chip}
  {#key chip.id}
    <span class="delta" class:gain={chip.amount > 0} class:loss={chip.amount < 0} aria-hidden="true">{chip.amount > 0 ? '+' : '−'}{Math.abs(chip.amount)}</span>
  {/key}
{/if}

<style>
  .delta {
    position: absolute; z-index: 3; left: 50%; bottom: 100%; padding: 1px 5px 2px; translate: -50% 0; pointer-events: none;
    border: 2px solid var(--px-ink); font: 850 13px/1.2 var(--font-label); white-space: nowrap;
    animation: delta-rise 1.25s steps(16, end) both;
  }
  .gain { color: var(--px-ink); background: var(--px-lime); }
  .loss { color: var(--px-ivory); background: var(--px-red); }
  @keyframes delta-rise {
    0% { transform: translateY(12px) scale(.6); opacity: 0; }
    14% { transform: translateY(-2px) scale(1.2); opacity: 1; }
    26%, 74% { transform: translateY(0) scale(1); opacity: 1; }
    100% { transform: translateY(-12px); opacity: 0; }
  }
</style>
