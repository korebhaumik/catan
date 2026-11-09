<script lang="ts">
  import { untrack } from 'svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import { getSettings } from './settings.svelte';

  let { value, pixel = false }: { value: number; pixel?: boolean } = $props();
  const settings = getSettings();
  let displayed = $state(untrack(() => value));

  $effect(() => {
    const target = value;
    const current = untrack(() => displayed);
    if (target <= current || settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayed = target;
      return;
    }
    const step = Math.ceil((target - current) / 6);
    const timer = setInterval(() => {
      displayed = Math.min(target, displayed + step);
      if (displayed === target) clearInterval(timer);
    }, 32);
    return () => clearInterval(timer);
  });
</script>

<span aria-hidden="true">
  {#if pixel}<PixelWord text={String(displayed)} />{:else}{displayed}{/if}
</span>
