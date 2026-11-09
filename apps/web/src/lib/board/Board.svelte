<script lang="ts">
  import { untrack } from 'svelte';
  import type { EdgeId, GameEvent, GameView, HexId, PlayerColor, VertexId } from '@catan/game-engine';
  import { TERRAIN_RESOURCE } from '@catan/game-engine';
  import { resourceLabels } from '$lib/ui/presentation';
  import { getSettings } from '$lib/ui/settings.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import PixelWord from '$lib/sprites/PixelWord.svelte';
  import HexTile from './HexTile.svelte';

  let { view, mode, onVertex, onEdge, onHex, production, built }: {
    view: GameView;
    mode: 'idle' | 'settlement' | 'road' | 'city' | 'robber';
    onVertex: (vertexId: VertexId) => void;
    onEdge: (edgeId: EdgeId) => void;
    onHex: (hexId: HexId) => void;
    production: GameEvent | null;
    built: GameEvent | null;
  } = $props();

  const settings = getSettings();
  const radius = 62;
  const half = Math.sqrt(3) * radius / 2;
  const hexShape = `0,${-radius} ${half},${-radius / 2} ${half},${radius / 2} 0,${radius} ${-half},${radius / 2} ${-half},${-radius / 2}`;
  const board = $derived(view.board);
  // GameTable keys this component by game ID. Copy the static geometry once because
  // the engine can freeze the original topology after the first local command.
  const map = untrack(() => {
    const { hexes, ports, vertices, edges } = $state.snapshot(view.board);
    return { hexes: Object.values(hexes), ports: Object.values(ports), vertices, edges };
  });
  const players = untrack(() => new Map(view.players.map(({ id, name, color }) => [id, { name, color }])));
  const myColor = $derived(players.get(view.viewerId ?? '')?.color ?? 'red');
  const setup = $derived(view.phase.kind === 'setup');
  const vertices = $derived(setup ? view.legal.setup.settlements : mode === 'settlement' ? view.legal.build.settlements : mode === 'city' ? view.legal.build.cities : []);
  const edges = $derived(setup ? view.legal.setup.roads : mode === 'road' ? view.legal.build.roads : []);
  const robberHexes = $derived(view.phase.kind === 'robber' ? new Set(view.legal.robberHexes) : new Set<HexId>());
  const rolledNumber = $derived(production?.data?.dice instanceof Array ? production.data.dice[0] + production.data.dice[1] : null);
  const rolledTiles = $derived(map.hexes.filter((hex) => hex.token === rolledNumber && hex.token !== null && hex.id !== board.robberHex));

  function position(id: VertexId) {
    return { x: map.vertices[id].x * radius, y: map.vertices[id].y * radius };
  }

  function piece(color: PlayerColor) {
    return `--px-piece:var(--player-${color});--px-piece-light:color-mix(in srgb,var(--player-${color}) 66%,var(--px-ivory))`;
  }

  const roadPatterns: Record<PlayerColor, string> = {
    red: '3 6', blue: '9 4', white: '2 3 2 9', orange: '15 4', green: '3 3 8 5', brown: '2 2',
  };
  const pieceMarks: Record<PlayerColor, string> = {
    red: 'M0 -5l4 4-4 4-4-4Z', blue: 'M-2 -5h4v1h2v4H2v2h-4V0h-2v-4h2Z', white: 'M-3 -4h6v6h-6Z',
    orange: 'M0 -6l5 8h-10Z', green: 'M-4 -2h8v3h-8Zm3-3h2v9h-2Z', brown: 'M-4 -4h3v3h-3Zm5 4h3v3H1Z',
  };

  function activate(event: KeyboardEvent, action: () => void) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  }

  const boardWidth = 724;
  const boardHeight = 632;
  let frame: HTMLElement;
  let viewportSize = $state<DOMRectReadOnly>();
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  const viewBox = $derived.by(() => {
    const { width, height } = viewportSize ?? { width: 0, height: 0 };
    if (!width || !height) return `${-boardWidth / 2} ${-boardHeight / 2} ${boardWidth} ${boardHeight}`;

    // Draw at the current zoom while keeping the board's centered fit and screen-space pan.
    const scale = Math.min(width / boardWidth, height / boardHeight) * zoom;
    const left = (-width / 2 - pan.x) / scale;
    const top = (-height / 2 - pan.y) / scale;
    return `${left} ${top} ${width / scale} ${height / scale}`;
  });
  const pointers = new Map<number, { x: number; y: number }>();
  let gestureMoved = false;

  function constrain(x: number, y: number, atZoom: number) {
    if (!frame) return;
    const limitX = frame.clientWidth * atZoom * .48;
    const limitY = frame.clientHeight * atZoom * .48;
    pan = { x: Math.max(-limitX, Math.min(x, limitX)), y: Math.max(-limitY, Math.min(y, limitY)) };
  }

  function magnify(next: number, x = 0, y = 0) {
    const clamped = Math.min(3.5, Math.max(1, next));
    const ratio = clamped / zoom;
    constrain(x + (pan.x - x) * ratio, y + (pan.y - y) * ratio, clamped);
    zoom = clamped;
  }

  function start(event: PointerEvent) {
    if (event.button !== 0) return;
    if (!pointers.size) gestureMoved = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function move(event: PointerEvent) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const { clientX: x, clientY: y } = event;
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (!gestureMoved && Math.hypot(x - last.x, y - last.y) < 5 && !other) return;
    gestureMoved = true;
    frame.setPointerCapture(event.pointerId);
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const next = Math.hypot(x - other.x, y - other.y);
      const rect = frame.getBoundingClientRect();
      if (before) magnify(zoom * next / before, (x + other.x) / 2 - rect.left - rect.width / 2, (y + other.y) / 2 - rect.top - rect.height / 2);
    }
    constrain(pan.x + (x - last.x) / (other ? 2 : 1), pan.y + (y - last.y) / (other ? 2 : 1), zoom);
    pointers.set(event.pointerId, { x, y });
  }

  function finish(event: PointerEvent) { pointers.delete(event.pointerId); }
  function clicked(event: MouseEvent, action: () => void) { if (event.detail === 0 || !gestureMoved) action(); }
  function reset() { zoom = 1; pan = { x: 0, y: 0 }; }

  const panKeys: Record<string, [number, number]> = {
    ArrowUp: [0, 32], ArrowDown: [0, -32], ArrowLeft: [32, 0], ArrowRight: [-32, 0],
  };

  function onMapKey(event: KeyboardEvent) {
    if (event.target !== frame) return;
    const offset = panKeys[event.key];
    if (offset) constrain(pan.x + offset[0], pan.y + offset[1], zoom);
    else if (event.key === 'Home') reset();
    else return;
    event.preventDefault();
  }

  function attachWheel(node: HTMLElement) {
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = node.getBoundingClientRect();
      magnify(zoom * (event.deltaY > 0 ? .91 : 1.1), event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', wheel) };
  }

  function portPosition(x: number, y: number) {
    const length = Math.hypot(x, y) || 1;
    return { x: x * radius + x / length * 43, y: y * radius + y / length * 43 };
  }

  const waves = Array.from({ length: 108 }, (_, i) => ({
    x: ((i * 167 + 38) % 848) - 424,
    y: ((i * 83 + 18) % 652) - 326,
    opacity: i % 3 ? .32 : .55,
  }));
  const leaves = Array.from({ length: 12 }, (_, i) => ({ x: (i * 89 % 710) - 355, y: (i * 67 % 510) - 255 }));

  let robber = $state<{ x: number; y: number; dx: number; dy: number; moved: boolean }>();
  $effect(() => {
    const hex = map.hexes.find((tile) => tile.id === board.robberHex);
    if (!hex) return;
    const x = hex.x * radius, y = hex.y * radius;
    const last = untrack(() => robber);
    if (last?.x === x && last.y === y) return;
    robber = { x, y, dx: (last?.x ?? x) - x, dy: (last?.y ?? y) - y, moved: !!last };
  });
</script>

<div class="board-frame" class:evening={settings.evening}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (Focus the map to pan with the arrow keys.) -->
  <div class="viewport" role="group" aria-label="Pannable map. Use arrow keys to pan and Home to recenter."
    tabindex="0" onkeydown={onMapKey} bind:this={frame} bind:contentRect={viewportSize} use:attachWheel onpointerdown={start}
    onpointermove={move} onpointerup={finish} onpointercancel={finish}
    onpointerleave={(event) => { if (!frame.hasPointerCapture(event.pointerId)) finish(event); }}>
    <svg class="board-svg" {viewBox} role="group" aria-label="Catan board">
      <defs>
        <polygon id="hex-shape" points={hexShape} />
        <clipPath id="terrain-cut"><use href="#hex-shape" /></clipPath>
        <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 0h40M0 0v40" stroke="var(--px-foam)" stroke-opacity=".13" stroke-dasharray="2 3" />
        </pattern>
      </defs>
      <g class="waves" aria-hidden="true">
        {#each waves as wave, i (i)}
          <path d="M0 2h8V0h9v2h9v2h-10V2H9v2H0Z" fill="var(--px-foam)"
            shape-rendering="crispEdges" opacity={wave.opacity} transform={`translate(${wave.x} ${wave.y})`} />
        {/each}
      </g>
      <rect x="-409" y="-312" width="818" height="624" fill="url(#map-grid)" pointer-events="none" />
      <g aria-hidden="true" pointer-events="none">
        {#each map.hexes as hex (hex.id)}
          <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 5})`}
            fill="var(--px-bark)" stroke="var(--px-surf)" stroke-width="16" stroke-linejoin="round" />
        {/each}
        {#each map.hexes as hex (hex.id)}
          <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 3})`}
            fill="var(--px-bark)" stroke="var(--px-foam)" stroke-width="7" stroke-linejoin="round" />
        {/each}
      </g>
      {#each map.hexes as hex (hex.id)}<HexTile {hex} {radius} />{/each}

      {#if production}
        {#key production.seq}
          {#each rolledTiles as hex (hex.id)}
            <use class="harvest-light" href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius})`} />
            {#if hex.terrain !== 'desert'}
              {@const resource = TERRAIN_RESOURCE[hex.terrain]}
              {#each Object.entries(board.buildings) as [id, building] (id)}
                {@const gained = (production.data?.production as Record<string, Record<string, number>> | undefined)?.[building.playerId]?.[resource]}
                {#if gained && map.vertices[id].hexes.includes(hex.id)}
                  {@const target = position(id)}
                  <g transform={`translate(${hex.x * radius} ${hex.y * radius})`}>
                    <g class="harvest-icon" style={`--dx:${target.x - hex.x * radius}px;--dy:${target.y - hex.y * radius - 18}px`}>
                      <PixelSprite name={resource} scale={1.8} x={-14} y={-12} />
                    </g>
                  </g>
                {/if}
              {/each}
            {/if}
          {/each}
        {/key}
      {/if}

      {#each map.ports as port (port.id)}
        {@const point = portPosition(port.x, port.y)}
        {@const portName = `${port.ratio}:1 ${port.resource ? resourceLabels[port.resource] : 'Any resource'} port`}
        <g class="map-port" role="img" aria-label={portName} transform={`translate(${point.x} ${point.y})`}>
          <title>{portName}</title>
          <path d={`M${port.x * radius - point.x} ${port.y * radius - point.y}L0 0`} stroke="var(--px-bark)" stroke-width="9" />
          <path d={`M${port.x * radius - point.x} ${port.y * radius - point.y}L0 0`} stroke="var(--px-tan)" stroke-width="5" stroke-dasharray="3 2" />
          <PixelSprite name="ship" scale={2} x={-16} y={-25} />
          <path d="M-22 -1h44v17h-44Z" fill="var(--px-ink)" />
          <path d="M-20 1h40v12h-40Z" fill="var(--px-bark)" />
          <svg x={port.resource ? -17 : -12} y="3" width="24" height="9"><PixelWord text={`${port.ratio}:1`} /></svg>
          {#if port.resource}<PixelSprite name={port.resource} scale={.8} x={7} y={1} />{/if}
        </g>
      {/each}

      {#each Object.entries(board.roads) as [edgeId, owner] (edgeId)}
        {@const edge = map.edges[edgeId]}
        {@const a = position(edge.v1)}
        {@const b = position(edge.v2)}
        {@const color = players.get(owner)?.color ?? 'red'}
        <g style={piece(color)}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--px-ink)" stroke-width="11" />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--px-piece)" stroke-width="7" />
          <line class="road-grain" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--px-piece-light)" stroke-width="2" stroke-dasharray="2 6" />
          {#if settings.patterns}
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--px-ink)" stroke-width="2" stroke-dasharray={roadPatterns[color]} />
          {/if}
        </g>
      {/each}

      {#each Object.entries(board.buildings) as [vertexId, building] (vertexId)}
        {@const point = position(vertexId)}
        {@const color = players.get(building.playerId)?.color ?? 'red'}
        <g transform={`translate(${point.x} ${point.y})`} style={piece(color)}>
          <title>{players.get(building.playerId)?.name} · {building.kind}</title>
          <PixelSprite name={building.kind} scale={2.05} x={-15} y={-20} />
          {#if building.kind === 'city'}
            <path class="city-flag" d="M1 -21h9v4H1Z" fill="var(--px-ivory)" />
          {:else}
            <rect class="window" x="0" y="-3" width="3" height="3" fill="var(--px-gold)" />
          {/if}
          {#if settings.patterns}<path d={pieceMarks[color]} fill="var(--px-ink)" transform="translate(-1 -8)" />{/if}
        </g>
      {/each}

      {#if built}
        {@const vertexId = built.data?.vertexId}
        {@const edgeId = built.data?.edgeId}
        {@const edge = typeof edgeId === 'string' ? map.edges[edgeId] : undefined}
        {@const a = typeof vertexId === 'string' && map.vertices[vertexId] ? position(vertexId) : edge ? position(edge.v1) : null}
        {@const b = edge ? position(edge.v2) : a}
        {#if a && b}
          {#key built.seq}
            <g class="build-smoke" transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}>
              <PixelSprite name="smoke" scale={2} x={-8} y={-8} />
            </g>
          {/key}
        {/if}
      {/if}

      {#if robber}
        {#key `${robber.x},${robber.y}`}
          <g class="robber" transform={`translate(${robber.x} ${robber.y})`}>
            <g class:hop={robber.moved} style={`--dx:${robber.dx}px;--dy:${robber.dy}px`}>
              <ellipse cy="9" rx="16" ry="4" fill="var(--px-ink)" opacity=".46" />
              <PixelSprite name="robber" scale={2.2} x={-17} y={-25} label="Robber" class="robber-idle" />
            </g>
          </g>
        {/key}
      {/if}

      {#if settings.particles}
        <g class="ambient" aria-hidden="true">
          {#each leaves as leaf, i (i)}
            <rect x={leaf.x} y={leaf.y} width="2" height="2" fill="var(--px-gold)" style:animation-delay={`${-i * .77}s`} />
          {/each}
        </g>
      {/if}

      {#each map.hexes.filter((hex) => robberHexes.has(hex.id)) as hex (hex.id)}
        <g transform={`translate(${hex.x * radius} ${hex.y * radius})`} class="spot robber-spot"
          role="button" tabindex="0" aria-label={`Move robber to ${hex.terrain}${hex.token ? ` ${hex.token}` : ''}`}
          onclick={(event) => clicked(event, () => onHex(hex.id))} onkeydown={(event) => activate(event, () => onHex(hex.id))}>
          <use href="#hex-shape" />
          <PixelSprite name="robber" scale={2} x={-16} y={-22} class="ghost" />
        </g>
      {/each}

      {#each edges as edgeId (edgeId)}
        {@const edge = map.edges[edgeId]}
        {@const a = position(edge.v1)}
        {@const b = position(edge.v2)}
        <g class="spot road-spot" style={piece(myColor)} role="button" tabindex="0"
          aria-label={`Build road at ${edgeId}`}
          onclick={(event) => clicked(event, () => onEdge(edgeId))} onkeydown={(event) => activate(event, () => onEdge(edgeId))}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" stroke-width="26" />
          <line class="road-dots" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          <line class="road-preview" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
        </g>
      {/each}

      {#each vertices as vertexId (vertexId)}
        {@const point = position(vertexId)}
        <g class="spot vertex-spot" transform={`translate(${point.x} ${point.y})`} style={piece(myColor)}
          role="button" tabindex="0" aria-label={`Place ${mode === 'city' ? 'city' : 'settlement'} at ${vertexId}`}
          onclick={(event) => clicked(event, () => onVertex(vertexId))} onkeydown={(event) => activate(event, () => onVertex(vertexId))}>
          <rect x="-14" y="-14" width="28" height="28" fill="transparent" />
          <path class="vertex-dot" d="M-3-7h6v2h2v2h2v6H5v2H3v2h-6V5h-2V3h-2v-6h2v-2h2Z" />
          <PixelSprite name={mode === 'city' ? 'city' : 'settlement'} scale={2.1} x={-15} y={-21} class="ghost" />
        </g>
      {/each}
    </svg>
  </div>

  <div class="compass" aria-hidden="true"><span>N</span><PixelSprite name="compass" scale={2} /></div>
  <div class="map-caption" aria-hidden="true">CATAN <b>·</b> ISLAND CHART</div>
  <div class="map-tools" aria-label="Map zoom controls">
    <button class="btn" type="button" aria-label="Zoom out" disabled={zoom <= 1} onclick={() => magnify(zoom / 1.3)}>−</button>
    <button class="btn" type="button" aria-label="Recenter board" title="Recenter board" onclick={reset}><PixelSprite name="compass" scale={1.2} /></button>
    <button class="btn" type="button" aria-label="Zoom in" disabled={zoom >= 3.5} onclick={() => magnify(zoom * 1.3)}>+</button>
  </div>
</div>

<style>
  .board-frame { position: relative; isolation: isolate; min-width: 0; overflow: hidden; background: var(--px-ocean); }
  .board-frame::after { content: ''; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 2px var(--px-ink), inset 0 0 0 4px #90b7a122, inset 0 0 45px 5px #102b35a3; }
  .viewport { touch-action: none; overflow: hidden; cursor: grab; background: var(--px-ocean); }
  .viewport:active { cursor: grabbing; }
  .viewport:focus-visible { outline-offset: -6px; }
  .board-svg { display: block; width: 100%; height: clamp(358px, calc(100svh - 410px), 740px); user-select: none; }
  .evening .board-svg { filter: sepia(.26) hue-rotate(329deg) brightness(.82); }
  .waves { animation: tide 4s steps(4, end) infinite alternate; }
  @keyframes tide { to { transform: translate(8px, 2px); } }
  .map-port { color: var(--px-ivory); }
  .map-port :global(.pixel-word) { width: 100%; height: 100%; }
  .spot { cursor: pointer; outline: none; }
  .spot :global(.ghost), .road-preview { opacity: 0; pointer-events: none; }
  .spot:is(:hover, :focus-visible) :global(.ghost), .spot:is(:hover, :focus-visible) .road-preview { opacity: .9; }
  .vertex-dot { fill: var(--px-ivory); stroke: var(--px-bark); stroke-width: 2; animation: pixel-pulse 1.2s steps(2, end) infinite; shape-rendering: crispEdges; }
  .vertex-spot:is(:hover, :focus-visible) .vertex-dot { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 6; }
  .road-dots { stroke: var(--px-ivory); stroke-width: 6; stroke-dasharray: 5 5; animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .road-preview { stroke: var(--px-piece); stroke-width: 9; }
  .road-spot:focus-visible .road-dots { stroke-width: 15; }
  .robber-spot use { fill: #f5ce7015; stroke: var(--px-gold); stroke-width: 3; stroke-dasharray: 5 5; }
  .robber-spot:is(:hover, :focus-visible) use { fill: #f5ce7044; stroke-width: 6; stroke-dasharray: none; }
  .robber, .harvest-icon, .harvest-light, .build-smoke, .ambient { pointer-events: none; }
  :global(.robber-idle), .city-flag { animation: pixel-bob 1s steps(2, end) infinite; }
  .window, .road-grain { animation: pixel-pulse 1.65s steps(2, end) infinite; }
  .hop { animation: robber-hop 400ms steps(6, end) both; }
  @keyframes robber-hop {
    from { transform: translate(var(--dx), var(--dy)); }
    55% { transform: translate(calc(var(--dx) * .4), calc(var(--dy) * .4 - 25px)); }
    to { transform: translate(0); }
  }
  .harvest-light { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 5; animation: harvest-flash .95s steps(5, end) both; }
  @keyframes harvest-flash { 0%, 65% { opacity: 0; } 35% { opacity: .64; } 100% { opacity: .12; } }
  .harvest-icon { animation: harvest-fly .95s steps(8, end) both; }
  @keyframes harvest-fly { 0%, 20% { opacity: 0; } 35% { opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)); opacity: 0; } }
  .build-smoke { animation: smoke-out .6s steps(5, end) both; }
  @keyframes smoke-out { to { translate: 0 -18px; opacity: 0; } }
  .ambient rect { animation: leaves 4s steps(6, end) infinite; }
  @keyframes leaves { 0%, 100% { opacity: 0; } 25%, 70% { opacity: .8; } to { transform: translate(24px, -28px); } }
  .compass { position: absolute; top: 16px; right: 16px; display: grid; justify-items: center; gap: 3px; color: var(--px-gold); font: 700 10px var(--font-label); pointer-events: none; }
  .map-caption { position: absolute; bottom: 16px; left: 16px; color: var(--px-ivory); font: 700 9px var(--font-label); letter-spacing: .16em; pointer-events: none; }
  .map-caption b { color: var(--px-gold); }
  .map-tools { position: absolute; right: 12px; bottom: 12px; z-index: var(--z-controls); display: flex; gap: 4px; }
  .map-tools button { padding: 0; width: 36px; min-height: 34px; }
  :global([data-motion='reduced']) .ambient, :global([data-motion='reduced']) .harvest-icon, :global([data-motion='reduced']) .build-smoke { display: none; }
  :global([data-motion='reduced']) .harvest-light { opacity: .3; }
  @media (prefers-reduced-motion: reduce) {
    .ambient, .harvest-icon, .build-smoke { display: none; }
    .harvest-light { opacity: .3; }
  }
  @media (max-width: 600px) {
    .board-frame { padding-bottom: 18px; }
    .board-svg { height: clamp(320px, 96vw, 468px); }
    .map-tools button { width: 40px; min-height: 40px; }
    .compass { top: 10px; right: 10px; }
  }
</style>
