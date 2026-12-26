<script lang="ts">
  import { COSTS, RESOURCES, type GameView, type Resource } from '@catan/game-engine';
  import PixelTooltip from '$lib/ui/PixelTooltip.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceStyle } from '$lib/sprites/pieces';
  import { resourceLabels } from '$lib/ui/presentation';

  type BuildMode = 'road' | 'settlement' | 'city';
  type Priced = keyof typeof COSTS;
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
    { label: 'Road', name: 'road', key: 'roads', scale: 1.9 },
    { label: 'Settlement', name: 'settlement', key: 'settlements', scale: 1.7 },
    { label: 'City', name: 'city', key: 'cities', scale: 1.45 },
  ] as const;
  const color = $derived(view.players.find((player) => player.id === view.viewerId)?.color ?? 'red');
  const free = $derived(view.turn.playerId === view.viewerId && view.turn.freeRoads > 0);

  function cost(kind: Priced) {
    if (kind === 'road' && free) return 'Free road';
    return RESOURCES.filter((resource) => COSTS[kind][resource])
      .map((resource) => `${COSTS[kind][resource]} ${resourceLabels[resource]}`).join(' · ');
  }
  /** One pip per card in the price, lit when the viewer holds it. */
  function pips(kind: Priced): { resource: Resource; held: boolean }[] {
    return RESOURCES.flatMap((resource) => Array.from({ length: COSTS[kind][resource] }, (_, index) => (
      { resource, held: (view.me?.resources[resource] ?? 0) > index })));
  }
</script>

{#snippet price(kind: Priced)}
  <span class="price" aria-hidden="true">
    {#if kind === 'road' && free}<b>Free</b>
    {:else}{#each pips(kind) as pip, i (i)}<span class:held={pip.held}><PixelSprite name={pip.resource} size={14} /></span>{/each}{/if}
  </span>
{/snippet}

<div class="actions" role="group" aria-label="Table actions" style={pieceStyle(color)}>
  <div class="tiles">
    {#each actions as action (action.name)}
      {@const available = view.legal.build[action.key].length > 0}
      <PixelTooltip text={cost(action.name)}>
        {#snippet children(description)}
          <button type="button" class="tile plate" class:ready={available} aria-pressed={mode === action.name} aria-describedby={description}
            disabled={!available} onclick={() => onBuild(action.name)}>
            <span class="art"><PixelSprite name={action.name} scale={action.scale} /></span>
            <span class="label">{action.label}</span>{@render price(action.name)}
          </button>
        {/snippet}
      </PixelTooltip>
    {/each}
    <PixelTooltip text={cost('devCard')}>
      {#snippet children(description)}
        <button type="button" class="tile plate" class:ready={hasCommand('buyDevCard')} aria-describedby={description}
          disabled={!hasCommand('buyDevCard')} onclick={onBuyDev}>
          <span class="art"><PixelSprite name="devBack" scale={2.3} /></span>
          <span class="label">Buy dev</span>{@render price('devCard')}
        </button>
      {/snippet}
    </PixelTooltip>
    <div class="slot">
      <button type="button" class="tile plate" onclick={onTrade} title="Trade with players or at the harbor">
        <span class="art"><PixelSprite name="monopoly" scale={1.8} /></span>
        <span class="label">Trade{#if view.trades.length}<span aria-hidden="true">{` · ${view.trades.length}`}</span>{/if}</span>
      </button>
    </div>
  </div>
  <div class="primary">
    {#if hasCommand('rollDice')}
      <button type="button" class="btn btn-primary roll" onclick={onRoll}>
        <span class="pair" aria-hidden="true"><PixelSprite name="dice5" scale={1.9} /><PixelSprite name="dice3" scale={1.9} /></span>Roll dice
      </button>
    {:else if hasCommand('endTurn')}
      <button type="button" class="btn btn-primary" onclick={onEndTurn}><PixelSprite name="hourglass" scale={1.9} />End turn</button>
    {:else}
      <!-- Keeps its place so the dock never changes height between turns. -->
      <div class="waiting plate"><PixelSprite name="hourglass" scale={1.5} />{view.turn.playerId === view.viewerId ? 'Your move' : 'Waiting'}</div>
    {/if}
  </div>
</div>

<style>
  .actions { display: flex; align-items: stretch; gap: 12px; min-width: 0; }
  .tiles { display: flex; gap: 8px; min-width: 0; }
  .slot { display: flex; }
  .tile {
    display: grid; grid-template-rows: minmax(0, 1fr) auto 15px; justify-items: center; align-items: center; gap: 3px; width: 78px; height: 96px; padding: 6px 3px 5px;
    color: var(--text); transition: transform var(--dur-1) var(--step-2);
  }
  .art { display: grid; place-items: center; }
  .label { font: 750 12px/1.2 var(--font-body); white-space: nowrap; }
  .price { display: flex; align-items: center; justify-content: center; height: 14px; }
  .price span { opacity: .42; filter: grayscale(.8) brightness(1.5); }
  .price .held { opacity: 1; filter: none; }
  .price b { color: var(--px-gold); font: 800 11px var(--font-label); }
  .tile:disabled { opacity: 1; }
  .tile:disabled :is(.art, .label) { opacity: .6; }
  .tile:hover:not(:disabled) { --plate: var(--panel-3); transform: translateY(-5px); }
  .tile:active:not(:disabled) { transform: translateY(2px); }
  .ready { box-shadow: inset 0 3px 0 var(--px-gold), var(--plate-edge), var(--plate-drop); animation: ready 420ms steps(4, end); }
  @keyframes ready { 40% { translate: 0 -9px; filter: brightness(1.5); } }
  .tile[aria-pressed='true'] { --plate: var(--px-paper); color: var(--px-ink); transform: translateY(-9px); box-shadow: inset 0 0 0 2px var(--px-gold), var(--plate-edge), 0 11px 0 #07121766; }
  .tile[aria-pressed='true'] .art { animation: pixel-bob .8s steps(2, end) infinite; }
  .primary { display: flex; width: 142px; }
  .primary > * { flex: 1; }
  .primary .btn { flex-direction: column; gap: 8px; height: 96px; font-size: 16px; font-weight: 850; }
  .waiting { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; color: var(--faint); font: 750 12px var(--font-body); }
  .pair { display: flex; gap: 6px; }
  .roll .pair > :global(*) { animation: rattle 2.4s steps(1, end) infinite; }
  .roll .pair > :global(:last-child) { animation-delay: .15s; }
  @keyframes rattle { 0%, 72%, 100% { rotate: 0deg; translate: 0 0; } 76% { rotate: -12deg; translate: 0 -4px; } 82% { rotate: 10deg; translate: 0 0; } 88% { rotate: -6deg; translate: 0 -2px; } }
  .primary .btn-primary { animation: arrive 340ms steps(5, end); }
  @keyframes arrive { from { translate: 0 26px; opacity: 0; } 70% { translate: 0 -5px; } }
  @media (max-width: 670px) {
    .actions { gap: 7px; flex-wrap: wrap; }
    .tiles { flex: 5 1 250px; gap: 7px; }
    .tiles > :global(*) { flex: 1 1 auto; min-width: 0; }
    .tile { width: 100%; height: 60px; grid-template-rows: minmax(0, 1fr) auto; padding: 5px 2px; }
    .price { display: none; }
    .label { max-width: 100%; overflow: hidden; font-size: 10.5px; letter-spacing: -.02em; }
    .art { zoom: .85; }
    .primary { flex: 1.7 1 96px; width: auto; }
    .primary .btn { height: 60px; min-height: 0; padding: 4px; gap: 4px; font-size: 13px; }
    .waiting { height: 60px; font-size: 11px; }
  }
  @media (max-height: 520px) {
    .tile { width: 58px; height: 60px; grid-template-rows: minmax(0, 1fr) auto; padding: 4px 1px; }
    .price { display: none; }
    .label { font-size: 10px; }
    .art { zoom: .8; }
    .primary { width: 104px; }
    .primary .btn { height: 60px; min-height: 0; gap: 4px; font-size: 13px; }
  }
</style>
