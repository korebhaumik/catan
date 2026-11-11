<script lang="ts">
  import { tick } from 'svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { awardLabels, type AwardNotice } from '$lib/ui/presentation';

  let { notice }: { notice: AwardNotice | null } = $props();
  let popup: HTMLDivElement;

  $effect(() => {
    const current = notice;
    let cancelled = false;
    // Show after modal mounting so a winning award stays above the final standings.
    void tick().then(() => {
      if (cancelled) return;
      if (current) popup.showPopover?.();
      else popup.hidePopover?.();
    });
    return () => { cancelled = true; };
  });
</script>

<div bind:this={popup} popover="manual" class="award-announcement panel frame-corners"
  role="status" aria-live="polite" aria-atomic="true">
  {#if notice}
    {#key notice.seq}
      <div class="celebration">
        <PixelSprite name={awardLabels[notice.award].icon} scale={2} />
        <span><strong>{notice.holderName}</strong> earned <b>{awardLabels[notice.award].name}</b><small>+2 victory points</small></span>
      </div>
    {/key}
  {/if}
</div>

<style>
  .award-announcement { position: fixed; inset: 16px 0 auto; margin: 0 auto; width: min(440px, calc(100% - 32px)); padding: 12px 16px; color: var(--text); border-color: var(--px-gold); pointer-events: none; z-index: var(--z-overlay); }
  .award-announcement:empty { display: none; }
  .celebration { display: flex; align-items: center; gap: 12px; animation: award-reveal .3s steps(5, end) both; }
  .celebration :global(.pixel-sprite) { flex-shrink: 0; }
  strong, b { color: var(--px-gold); }
  small { display: block; color: var(--muted); margin-top: 4px; }
  @keyframes award-reveal { from { transform: translateY(-12px); opacity: 0; } to { transform: none; opacity: 1; } }
  :global([data-motion='reduced']) .celebration { animation: none; }
  @media (prefers-reduced-motion: reduce) { .celebration { animation: none; } }
</style>
