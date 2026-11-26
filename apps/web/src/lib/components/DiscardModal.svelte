<script lang="ts">
  import type { Snippet } from 'svelte';
  import { RESOURCES, emptyResources, resourceTotal, type Resource, type ResourceMap } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';

  let { amount, resources, onDiscard, error, controls }: {
    amount: number;
    resources: ResourceMap;
    onDiscard: (resources: Partial<ResourceMap>) => void;
    error: string | null;
    controls?: Snippet;
  } = $props();

  const counts = $state<ResourceMap>(emptyResources());
  const total = $derived(resourceTotal(counts));

  function adjust(resource: Resource, delta: number) {
    const next = counts[resource] + delta;
    if (next < 0 || next > resources[resource] || (delta > 0 && total >= amount)) return;
    counts[resource] = next;
  }
</script>

<PixelModal title="Discard resources" eyebrow="Robber · step 1" icon="robber">
  <p class="muted">A 7 was rolled. Choose exactly {amount} resources to return to the bank.</p>
  {#if error}<p role="alert" class="text-[var(--danger)]">{error}</p>{/if}
  <div class="choices">
    {#each RESOURCES as resource (resource)}
      <div class="choice">
        <PixelSprite name={resource} scale={1.5} />
        <strong>{resourceLabels[resource]}</strong>
        <small class="muted">{resources[resource]} held</small>
        <div class="adjust">
          <PixelButton aria-label={`Keep one ${resourceLabels[resource]}`} disabled={!counts[resource]} onclick={() => adjust(resource, -1)}>−</PixelButton>
          <b>{counts[resource]}</b>
          <PixelButton aria-label={`Discard one ${resourceLabels[resource]}`} disabled={counts[resource] >= resources[resource] || total >= amount} onclick={() => adjust(resource, 1)}>+</PixelButton>
        </div>
      </div>
    {/each}
  </div>
  <div class="confirm">
    <span aria-live="polite">{total} / {amount} selected</span>
    <PixelButton primary disabled={total !== amount} onclick={() => onDiscard({ ...counts })}>Discard</PixelButton>
  </div>
  {@render controls?.()}
</PixelModal>

<style>
  .choices { display: grid; gap: 2px; margin: 14px 0; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .choice, .adjust, .confirm { display: flex; align-items: center; gap: 7px; }
  .choice { min-height: 46px; padding: 4px 8px; background: var(--panel-2); }
  .adjust b { min-width: 2ch; text-align: center; color: var(--px-gold); font: 800 1.05em var(--font-label); }
  .choice strong { font-weight: 800; }
  .adjust { margin-left: auto; }
  .adjust :global(.btn) { min-height: 32px; padding-inline: 8px; }
  .confirm { justify-content: space-between; padding-top: 12px; border-top: 2px solid var(--line-soft); }
  .confirm span { font: 700 var(--small) var(--font-label); color: var(--muted); }
  .confirm :global(.btn) { min-width: 140px; min-height: 44px; }
</style>
