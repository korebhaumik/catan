<script lang="ts">
  import { COSTS, RESOURCES, type GameView } from '@catan/game-engine';
  import PixelTooltip from '$lib/ui/PixelTooltip.svelte';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import { resourceLabels } from '$lib/ui/presentation';

  type BuildMode = 'road' | 'settlement' | 'city';
  let { view, mode, onRoll, onEndTurn, onBuild, onBuyDev, onTrade }: {
    view: GameView;
    mode: 'idle' | BuildMode | 'robber';
    onRoll: () => void;
    onEndTurn: () => void;
    onBuild: (mode: BuildMode) => void;
    onBuyDev: () => void;
    onTrade: () => void;
  } = $props();

  const hasCommand = (type: string) => view.legal.commands.some((command) => command.type === type);
  const actions = [
    { label: 'Road', name: 'road', key: 'roads' },
    { label: 'Settlement', name: 'settlement', key: 'settlements' },
    { label: 'City', name: 'city', key: 'cities' },
  ] as const;

  function cost(kind: keyof typeof COSTS) {
    if (kind === 'road' && view.turn.freeRoads > 0) return 'Free road';
    return RESOURCES.filter((resource) => COSTS[kind][resource])
      .map((resource) => `${COSTS[kind][resource]} ${resourceLabels[resource]}`).join(' · ');
  }
</script>

<div class="actions" aria-label="Table actions">
  {#if hasCommand('rollDice')}
    <PixelButton icon="dice5" primary onclick={onRoll}>Roll dice</PixelButton>
  {/if}
  {#each actions as action (action.name)}
    <PixelTooltip text={cost(action.name)}>
      {#snippet children(description)}
        <PixelButton icon={action.name} aria-pressed={mode === action.name} aria-describedby={description}
          disabled={!view.legal.build[action.key].length} onclick={() => onBuild(action.name)}>{action.label}</PixelButton>
      {/snippet}
    </PixelTooltip>
  {/each}
  <PixelButton icon="monopoly" onclick={onTrade} title="Trade with players or at the harbor">Trade{view.trade ? ' •' : ''}</PixelButton>
  <PixelTooltip text={cost('devCard')}>
    {#snippet children(description)}
      <PixelButton icon="devBack" aria-describedby={description} disabled={!hasCommand('buyDevCard')} onclick={onBuyDev}>Buy dev</PixelButton>
    {/snippet}
  </PixelTooltip>
  {#if hasCommand('endTurn')}
    <PixelButton icon="hourglass" primary onclick={onEndTurn}>End turn</PixelButton>
  {/if}
</div>

<style>
  .actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 10px 12px; background: var(--surface-sunk); border-top: 2px solid var(--px-ink); box-shadow: inset 0 2px 0 #00000040; }
  .actions :global(.btn) { flex: 1 0 auto; min-height: 42px; }
  .actions :global(.btn-primary) { flex-grow: 1.6; }
  @media (max-width: 560px) { .actions :global(.btn) { min-height: 40px; padding-inline: 7px; } }
</style>
