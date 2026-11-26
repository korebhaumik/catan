<script lang="ts">
  import type { Snippet } from 'svelte';
  import { RESOURCES, type Resource } from '@catan/game-engine';
  import { devCards } from '$lib/ui/presentation';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import ResourceCard from './ResourceCard.svelte';

  let { mode, onConfirm, onCancel, controls }: {
    mode: 'yearOfPlenty' | 'monopoly';
    onConfirm: (value: [Resource, Resource] | Resource) => void;
    onCancel: () => void;
    controls?: Snippet;
  } = $props();

  let first = $state<Resource>('wood');
  let second = $state<Resource>('wheat');
  const info = $derived(devCards[mode]);
</script>

<PixelModal title={info.name} eyebrow="Play a development card" icon={info.art} wide onClose={onCancel}>
  <p class="muted">{info.description}</p>
  <h3 class="pixel-label">{mode === 'monopoly' ? 'Resource to claim' : 'First resource'}</h3>
  <div class="choices">
    {#each RESOURCES as resource (resource)}
      <ResourceCard {resource} selected={resource === first} onclick={() => first = resource} />
    {/each}
  </div>
  {#if mode === 'yearOfPlenty'}
    <h3 class="pixel-label">Second resource</h3>
    <div class="choices">
      {#each RESOURCES as resource (resource)}
        <ResourceCard {resource} selected={resource === second} onclick={() => second = resource} />
      {/each}
    </div>
  {/if}
  <PixelButton primary class="dev-confirm" onclick={() => onConfirm(mode === 'monopoly' ? first : [first, second])}>
    {mode === 'monopoly' ? 'Monopolize' : 'Take resources'}
  </PixelButton>
  {@render controls?.()}
</PixelModal>

<style>
  h3 { margin: 12px 0 6px; }
  .choices { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; }
  :global(.btn.dev-confirm) { width: 100%; min-height: 46px; }
</style>
