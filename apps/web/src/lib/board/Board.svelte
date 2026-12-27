<script lang="ts">
  import { untrack } from 'svelte';
  import type { EdgeId, GameEvent, GameView, HexId, PlayerColor, PlayerId, VertexId } from '@catan/game-engine';
  import { BOARD_MAPS, defaultBoardMap } from '@catan/game-engine';
  import { getSettings, prefersReducedMotion } from '$lib/ui/settings.svelte';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import BuildingSprite from '$lib/sprites/BuildingSprite.svelte';
  import HarborSprite from '$lib/sprites/HarborSprite.svelte';
  import PixelSpan from '$lib/sprites/PixelSpan.svelte';
  import { pieceStyle, roadPatterns } from '$lib/sprites/pieces';
  import { mapPortVertices } from './portVertices';
  import { BOARD_RADIUS, NO_INSETS, boardDimensions, boardViewBox, constrainPan, safeCenter, zoomAt, type Insets } from './viewport';
  import HexTile from './HexTile.svelte';
  import { stepLoops } from './stepLoops';

  let { view, mode, onVertex, onEdge, onHex, production, built, highlightedPlayerId, insets = NO_INSETS }: {
    view: GameView;
    mode: 'idle' | 'settlement' | 'road' | 'city' | 'robber';
    onVertex: (vertexId: VertexId) => void;
    onEdge: (edgeId: EdgeId) => void;
    onHex: (hexId: HexId) => void;
    production: GameEvent | null;
    built: GameEvent | null;
    highlightedPlayerId: PlayerId | null;
    /** Space taken by the floating UI. The island is framed inside what is left. */
    insets?: Insets;
  } = $props();

  const settings = getSettings();
  const radius = BOARD_RADIUS;
  const half = Math.sqrt(3) * radius / 2;
  const hexShape = `0,${-radius} ${half},${-radius / 2} ${half},${radius / 2} 0,${radius} ${-half},${radius / 2} ${-half},${-radius / 2}`;
  const board = $derived(view.board);
  // GameTable keys this component by game ID. Copy the static geometry once because
  // the engine can freeze the original topology after the first local command.
  const map = untrack(() => {
    const { hexes, ports, vertices, edges } = $state.snapshot(view.board);
    return { hexes: Object.values(hexes), hexById: hexes, ports: Object.values(ports), vertices, edges };
  });
  const players = untrack(() => new Map(view.players.map(({ id, name, color }) => [id, { name, color }])));
  const myColor = $derived(players.get(view.viewerId ?? '')?.color ?? 'red');
  const setup = $derived(view.phase.kind === 'setup');
  const vertices = $derived(setup ? view.legal.setup.settlements : mode === 'settlement' ? view.legal.build.settlements : mode === 'city' ? view.legal.build.cities : []);
  const edges = $derived(setup ? view.legal.setup.roads : mode === 'road' ? view.legal.build.roads : []);
  const robberHexes = $derived(view.phase.kind === 'robber' ? new Set(view.legal.robberHexes) : new Set<HexId>());
  const rolledNumber = $derived(production?.data?.dice instanceof Array ? production.data.dice[0] + production.data.dice[1] : null);
  const rolledTiles = $derived(map.hexes.filter((hex) => hex.token === rolledNumber && hex.token !== null && hex.id !== board.robberHex));
  const producing = $derived(new Set(production ? rolledTiles.flatMap((hex) =>
    Object.keys(board.buildings).filter((id) => map.vertices[id].hexes.includes(hex.id))) : []));
  const robberBlocks = $derived(rolledNumber !== null && map.hexById[board.robberHex]?.token === rolledNumber);

  function position(id: VertexId) {
    return { x: map.vertices[id].x * radius, y: map.vertices[id].y * radius };
  }

  /** Where other roads lead from each end of this one, so the art can join them cleanly. */
  function roadJoins(edgeId: EdgeId) {
    const from = (vertexId: VertexId) => map.vertices[vertexId].edges
      .filter((id) => id !== edgeId && board.roads[id])
      .map((id) => position(map.edges[id].v1 === vertexId ? map.edges[id].v2 : map.edges[id].v1));
    return { a: from(map.edges[edgeId].v1), b: from(map.edges[edgeId].v2) };
  }

  const portVertices = new Set(map.ports.flatMap((port) => port.vertices));

  function activate(event: KeyboardEvent, action: () => void) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      action();
    }
  }

  // The isometric view and its art load the first time they are needed. The flat map stays up until
  // every picture is ready, and stays for good if they cannot be fetched.
  type IsoView = typeof import('./iso');
  let iso = $state.raw<IsoView>();
  /** The light of the pictures on show. It follows the evening setting once the new ones are ready. */
  let isoTime = $state<'day' | 'evening'>('day');
  let isoFailed = $state(false);
  let plainSea = $state(false);
  const isometric = $derived(settings.isometric && iso !== undefined);
  const lively = $derived(settings.particles && !prefersReducedMotion(settings));
  // Someone who already prefers the isometric view waits briefly for it instead of seeing the flat map first.
  const ISO_WAIT_MS = 2500;
  let patient = $state(true);
  const waiting = $derived(settings.isometric && !iso && !isoFailed && patient);
  // The first view of a game keeps its own entrance; switching views later plays a short tilt.
  let switched = $state(false);
  const tilting = $derived(switched && isometric === settings.isometric);
  $effect(() => {
    if (!settings.isometric) { isoFailed = false; return; }
    const time = settings.evening ? 'evening' : 'day';
    let current = true;
    const timer = setTimeout(() => patient = false, ISO_WAIT_MS);
    void (async () => {
      try {
        const loaded = await import('./iso');
        await loaded.prepareIsland(map.hexes, time);
        if (current) { iso = loaded; isoTime = time; }
      } catch (error) {
        console.warn('Could not load the isometric view:', error);
        if (current && !iso) isoFailed = true;
      }
    })();
    return () => { current = false; clearTimeout(timer); };
  });
  function switchView() {
    switched = true;
    patient = false;
    settings.isometric = !settings.isometric;
    reset();
  }

  const flatDimensions = boardDimensions(Object.values(map.vertices));
  const dimensions = $derived(isometric && iso ? iso.isoDimensions(Object.values(map.vertices)) : flatDimensions);
  // A new game assembles the island tile by tile, from the centre out. GameTable remounts the board per game.
  const opening = untrack(() => view.seq === 0);
  const intro = $derived(opening && !switched);
  const dropOrder = new Map([...map.hexes].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
    .map((hex, index) => [hex.id, index / map.hexes.length]));
  const mapName = $derived(BOARD_MAPS[view.config.mapId ?? defaultBoardMap(view.config.playerCount)].name.toUpperCase());
  let frame = $state<HTMLElement>()!;
  let viewportSize = $state<DOMRectReadOnly>();
  let zoom = $state(1);
  let pan = $state({ x: 0, y: 0 });
  let explored = $state(false);
  const viewBox = $derived(boardViewBox(dimensions, viewportSize, zoom, pan, insets));
  // Enlarged past what the normal isometric pictures hold, the map switches to a more detailed set.
  const stretched = $derived.by(() => {
    if (!isometric || !iso || !viewportSize || !frame) return false;
    // Measured on screen, because the interface size setting scales the map too.
    return iso.isStretched(frame.getBoundingClientRect().width * devicePixelRatio / Number(viewBox.split(' ')[2]));
  });
  const SHARPEN_DELAY_MS = 150;
  $effect(() => {
    if (!iso) return;
    const view = iso, time = isoTime, wanted = stretched;
    const timer = setTimeout(() => wanted ? void view.sharpenIsland(map.hexes, time) : view.soften(), SHARPEN_DELAY_MS);
    return () => clearTimeout(timer);
  });
  const pointers = new Map<number, { x: number; y: number }>();
  let gestureMoved = false;

  function constrain(x: number, y: number, atZoom: number) {
    if (!frame) return;
    explored = true;
    pan = constrainPan({ x, y }, { width: frame.clientWidth, height: frame.clientHeight }, atZoom);
  }

  // The anchor is measured from the viewport centre; the island is centred in the free area instead.
  function magnify(next: number, x = safeCenter(insets).x, y = safeCenter(insets).y) {
    const center = safeCenter(insets);
    const magnified = zoomAt(zoom, next, pan, { x: x - center.x, y: y - center.y });
    constrain(magnified.pan.x, magnified.pan.y, magnified.zoom);
    zoom = magnified.zoom;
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
    const rect = frame.getBoundingClientRect();
    const layoutScale = (viewportSize?.width ?? frame.clientWidth) / rect.width;
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const next = Math.hypot(x - other.x, y - other.y);
      if (before) magnify(
        zoom * next / before,
        ((x + other.x) / 2 - rect.left - rect.width / 2) * layoutScale,
        ((y + other.y) / 2 - rect.top - rect.height / 2) * layoutScale,
      );
    }
    const dragScale = layoutScale / (other ? 2 : 1);
    constrain(pan.x + (x - last.x) * dragScale, pan.y + (y - last.y) * dragScale, zoom);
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
      // Pointer coordinates are measured after CSS zoom. Pan is in layout pixels.
      const layoutScale = (viewportSize?.width ?? node.clientWidth) / box.width;
      magnify(
        zoom * (event.deltaY > 0 ? .91 : 1.1),
        (event.clientX - box.left - box.width / 2) * layoutScale,
        (event.clientY - box.top - box.height / 2) * layoutScale,
      );
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return { destroy: () => node.removeEventListener('wheel', wheel) };
  }

  function portPosition(x: number, y: number, edgeId: EdgeId) {
    const preset = view.config.mapId && BOARD_MAPS[view.config.mapId].rows;
    const land = preset ? map.hexById[map.edges[edgeId].hexes[0]] : undefined;
    const dx = x - (land?.x ?? 0);
    const dy = y - (land?.y ?? 0);
    const length = Math.hypot(dx, dy) || 1;
    return { x: x * radius + dx / length * 43, y: y * radius + dy / length * 43 };
  }

  // The sea fills any screen shape, so waves and the chart grid are repeating patterns.
  const SEA = 12_000;
  const WAVE_TILE = { width: 560, height: 420 };
  const currents = [0, 1, 2].map((phase) => Array.from({ length: 13 }, (_, i) => ({
    x: ((i * 3 + phase) * 167 + 38) % (WAVE_TILE.width - 26),
    y: ((i * 3 + phase) * 83 + 18) % (WAVE_TILE.height - 6),
    opacity: i % 3 ? .3 : .5,
  })));
  // Depth contours around the coast, widest and deepest first.
  const shallows = [[188, 7], [128, 14], [74, 24]] as const;
  const leaves = Array.from({ length: 12 }, (_, i) => ({ x: (i * 89 % 710) - 355, y: (i * 67 % 510) - 255 }));

  // Stand the robber just behind the number token so the blocked number stays readable.
  const ROBBER_LIFT = 20;
  let robber = $state<{ x: number; y: number; dx: number; dy: number; moved: boolean; lift: number }>();
  $effect(() => {
    const hex = map.hexes.find((tile) => tile.id === board.robberHex);
    if (!hex) return;
    const x = hex.x * radius, y = hex.y * radius;
    const last = untrack(() => robber);
    if (last?.x === x && last.y === y) return;
    robber = { x, y, dx: (last?.x ?? x) - x, dy: (last?.y ?? y) - y, moved: !!last, lift: hex.token === null ? 0 : ROBBER_LIFT };
  });
</script>

<div class="board-frame" class:evening={settings.evening} class:isometric style={`--inset-right:${insets.right}px;--inset-bottom:${insets.bottom}px`}>
  {#if settings.evening && !isometric}<div class="glitter" aria-hidden="true"></div>{/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (Focus the map to pan with the arrow keys.) -->
  <div class="viewport" role="group" aria-label="Pannable map. Use arrow keys to pan and Home to recenter."
    tabindex="0" onkeydown={onMapKey} bind:this={frame} bind:contentRect={viewportSize} use:attachWheel onpointerdown={start}
    onpointermove={move} onpointerup={finish} onpointercancel={finish}
    onpointerleave={(event) => { if (!frame.hasPointerCapture(event.pointerId)) finish(event); }}>
    {#if isometric && iso && viewportSize && !plainSea}
      <iso.Sea hexes={map.hexes} {viewBox} width={viewportSize.width} evening={settings.evening}
        still={prefersReducedMotion(settings)} onFallback={() => plainSea = true} />
    {/if}
    {#if isometric && iso && viewportSize && lively}
      <iso.IsoLife layer="sea" {viewBox} width={viewportSize.width} reach={dimensions} />
    {/if}
    {#if !waiting}
    {#key isometric}
    <svg class="board-svg" class:tilted={tilting} {viewBox} role="group" aria-label="Catan board" data-view={isometric ? 'isometric' : 'flat'} use:stepLoops>
      {#if isometric && iso}
        <iso.IsoScene time={isoTime} {map} {board} {players} {myColor} {mode} {vertices} {edges} {robberHexes} {position} {robber} {robberBlocks} {production} {rolledTiles}
          {producing} {built} {highlightedPlayerId} {dropOrder} entrance={intro || switched} {plainSea} {clicked} {activate} {onVertex} {onEdge} {onHex} />
      {:else}
      <defs>
        <polygon id="hex-shape" points={hexShape} />
        <clipPath id="terrain-cut"><use href="#hex-shape" /></clipPath>
        <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 0h40M0 0v40" stroke="var(--px-foam)" stroke-opacity=".1" stroke-dasharray="2 3" />
        </pattern>
        {#each currents as current, phase (phase)}
          <pattern id={`sea-${phase}`} width={WAVE_TILE.width} height={WAVE_TILE.height} patternUnits="userSpaceOnUse">
            {#each current as wave, i (i)}
              <path d="M0 2h8V0h9v2h9v2h-10V2H9v2H0Z" fill="var(--px-foam)"
                shape-rendering="crispEdges" opacity={wave.opacity} transform={`translate(${wave.x} ${wave.y})`} />
            {/each}
          </pattern>
        {/each}
      </defs>
      <g class="shallows" class:coast-intro={intro} aria-hidden="true" pointer-events="none">
        {#each shallows as [width, mix] (width)}
          {#each map.hexes as hex (hex.id)}
            <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius})`} stroke-width={width}
              style={`--mix:${mix}%`} class="shallow" />
          {/each}
        {/each}
      </g>
      <g aria-hidden="true" pointer-events="none">
        {#each currents as _, phase (phase)}
          <g class="waves" style:animation-delay={`${-phase * 2.4}s`}>
            <rect x={-SEA / 2} y={-SEA / 2} width={SEA} height={SEA} fill={`url(#sea-${phase})`} />
          </g>
        {/each}
      </g>
      <rect x={-SEA / 2} y={-SEA / 2} width={SEA} height={SEA} fill="url(#map-grid)" pointer-events="none" />
      <g class="coast" class:coast-intro={intro} aria-hidden="true" pointer-events="none">
        {#each map.hexes as hex (hex.id)}
          <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 5})`}
            fill="var(--px-bark)" stroke="var(--px-surf)" stroke-width="16" stroke-linejoin="round" />
        {/each}
        {#each map.hexes as hex (hex.id)}
          <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 3})`}
            fill="var(--px-bark)" stroke="var(--px-foam)" stroke-width="7" stroke-linejoin="round" />
        {/each}
      </g>
      {#each map.hexes as hex (hex.id)}
        <g class:tile-intro={intro} style:--order={dropOrder.get(hex.id)} data-anchor={`hex:${hex.id}`}>
          <HexTile {hex} {radius} blocked={hex.id === board.robberHex}
            rolled={production !== null && hex.token === rolledNumber && hex.id !== board.robberHex} />
        </g>
      {/each}

      {#if production}
        {#key production.seq}
          {#each rolledTiles as hex (hex.id)}
            <use class="harvest-light" href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius})`} />
          {/each}
        {/key}
      {/if}

      <g class:harbor-intro={intro}>
      {#each map.ports as port (port.id)}
        {@const dock = portPosition(port.x, port.y, port.edgeId)}
        {@const claimedVertex = port.vertices.find((id) => board.buildings[id])}
        {@const building = claimedVertex ? board.buildings[claimedVertex] : undefined}
        <HarborSprite {dock} vertices={mapPortVertices(port, position)} ratio={port.ratio}
          resource={port.resource} patterned={settings.patterns} claim={building ? {
            side: claimedVertex === port.vertices[0] ? 0 : 1,
            color: players.get(building.playerId)?.color ?? 'red',
            kind: building.kind,
            placing: built?.data?.vertexId === claimedVertex,
          } : undefined} />
      {/each}
      </g>

      {#if settings.evening}
        <g class="long-shadows" aria-hidden="true" shape-rendering="crispEdges">
          {#each Object.entries(board.buildings) as [vertexId, building] (vertexId)}
            {@const point = position(vertexId)}
            <path d={building.kind === 'city' ? 'M-24 4H24V14H28V24H32V36H-10V26H-15V16H-20V10H-24Z' : 'M-15 5H15V13H18V21H21V29H-5V22H-9V14H-13V9H-15Z'}
              transform={`translate(${point.x} ${point.y})`} />
          {/each}
        </g>
      {/if}

      {#each Object.entries(board.roads) as [edgeId, owner] (edgeId)}
        {@const edge = map.edges[edgeId]}
        {@const a = position(edge.v1)}
        {@const b = position(edge.v2)}
        {@const color = players.get(owner)?.color ?? 'red'}
        <g class:dimmed-piece={highlightedPlayerId !== null && owner !== highlightedPlayerId} style={pieceStyle(color)}>
          {#if owner === highlightedPlayerId}
            <line class="presence-road" x1={a.x} y1={a.y} x2={b.x} y2={b.y} aria-hidden="true" />
          {/if}
          <PixelSpan {a} {b} kind="road" placing={built?.data?.edgeId === edgeId}
            patterned={settings.patterns} pattern={roadPatterns[color]} joins={roadJoins(edgeId)} />
        </g>
      {/each}

      {#each Object.entries(board.buildings) as [vertexId, building] (vertexId)}
        {@const point = position(vertexId)}
        {@const color = players.get(building.playerId)?.color ?? 'red'}
        {@const city = building.kind === 'city'}
        <g class:dimmed-piece={highlightedPlayerId !== null && building.playerId !== highlightedPlayerId}
          class:cheer={producing.has(vertexId)}
          transform={`translate(${point.x} ${point.y})`}>
          <title>{players.get(building.playerId)?.name} · {building.kind}</title>
          {#if building.playerId === highlightedPlayerId}
            <rect class="presence-building" x={city ? -24 : -17} y={city ? -36 : -26}
              width={city ? 48 : 34} height={city ? 43 : 32} aria-hidden="true" />
          {/if}
          <BuildingSprite kind={building.kind} {color} patterned={settings.patterns} placing={built?.data?.vertexId === vertexId} />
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
            <g transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`} pointer-events="none"
              style={pieceStyle(players.get(built.playerId ?? '')?.color ?? 'red')}>
              <circle class="build-ring" r="30" />
              <g class="build-smoke left"><PixelSprite name="smoke" scale={2} x={-20} y={-4} /></g>
              <g class="build-smoke right"><PixelSprite name="smoke" scale={2} x={2} y={-4} /></g>
            </g>
          {/key}
        {/if}
      {/if}

      {#if robber}
        {#key `${robber.x},${robber.y}`}
          <g class="robber" class:robber-intro={intro && !robber.moved} transform={`translate(${robber.x} ${robber.y})`}>
            {#if robber.moved}<use class="robber-impact" href="#hex-shape" />{/if}
            <g class:stride={robber.moved} style={`--dx:${robber.dx}px;--dy:${robber.dy}px`}>
              <g transform={`translate(0 ${-robber.lift})`}>
                <ellipse cy="9" rx="16" ry="4" fill="var(--px-ink)" opacity=".46" />
                <g class:hop={robber.moved} class:guarding={robberBlocks}>
                  <PixelSprite name="robber" scale={2.2} x={-17} y={-25} label="Robber" class="robber-idle" />
                </g>
              </g>
            </g>
          </g>
        {/key}
        {@const blockedHex = map.hexById[board.robberHex]}
        {#if blockedHex && blockedHex.token !== null}
          <HexTile hex={blockedHex} {radius} blocked part="token" />
        {/if}
      {/if}

      {#if settings.particles}
        <g class="ambient" aria-hidden="true">
          {#each leaves as leaf, i (i)}
            <rect x={leaf.x} y={leaf.y} width="2" height="2" fill="var(--px-gold)" style:animation-delay={`${-i * .8}s`} />
          {/each}
        </g>
      {/if}

      {#each map.hexes.filter((hex) => robberHexes.has(hex.id)) as hex (hex.id)}
        <g transform={`translate(${hex.x * radius} ${hex.y * radius})`} class="spot robber-spot"
          role="button" tabindex="0" aria-label={`Move robber to ${hex.terrain}${hex.token ? ` ${hex.token}` : ''}`}
          onclick={(event) => clicked(event, () => onHex(hex.id))} onkeydown={(event) => activate(event, () => onHex(hex.id))}>
          <use href="#hex-shape" />
          <PixelSprite name="robber" scale={2} x={-16} y={-22 - (hex.token === null ? 0 : ROBBER_LIFT)} class="ghost" />
        </g>
      {/each}

      {#each edges as edgeId (edgeId)}
        {@const edge = map.edges[edgeId]}
        {@const a = position(edge.v1)}
        {@const b = position(edge.v2)}
        <g class="spot road-spot" style={pieceStyle(myColor)} role="button" tabindex="0"
          aria-label={`Build road at ${edgeId}`}
          onclick={(event) => clicked(event, () => onEdge(edgeId))} onkeydown={(event) => activate(event, () => onEdge(edgeId))}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" stroke-width="26" />
          <line class="road-dots" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          <g class="road-preview"><PixelSpan {a} {b} kind="road" patterned={settings.patterns} pattern={roadPatterns[myColor]} joins={roadJoins(edgeId)} /></g>
        </g>
      {/each}

      <g class:harbor-intro={intro}>
      {#each vertices as vertexId (vertexId)}
        {@const point = position(vertexId)}
        <g class="spot vertex-spot" class:port-spot={portVertices.has(vertexId) && !board.buildings[vertexId]} transform={`translate(${point.x} ${point.y})`} style={pieceStyle(myColor)}
          role="button" tabindex="0" aria-label={`Place ${mode === 'city' ? 'city' : 'settlement'} at ${vertexId}`}
          onclick={(event) => clicked(event, () => onVertex(vertexId))} onkeydown={(event) => activate(event, () => onVertex(vertexId))}>
          <rect x="-14" y="-14" width="28" height="28" fill="transparent" />
          <path class="vertex-dot" d="M-3-7h6v2h2v2h2v6H5v2H3v2h-6V5h-2V3h-2v-6h2v-2h2Z" />
          <g class="ghost"><BuildingSprite kind={mode === 'city' ? 'city' : 'settlement'} color={myColor} patterned={settings.patterns} ghost /></g>
        </g>
      {/each}
      </g>
      {/if}
    </svg>
    {/key}
    {/if}
    {#if isometric && iso && viewportSize && lively}
      <iso.IsoLife layer="sky" {viewBox} width={viewportSize.width} reach={dimensions} />
    {/if}
  </div>

  <div class="map-tools">
    <div class="map-caption" aria-hidden="true">
      <span>{mapName} · {view.config.playerCount} SETTLERS</span>
      {#if !explored}<small class="mouse-hint">Scroll to zoom, drag to move</small><small class="touch-hint">Pinch to zoom, drag to move</small>{/if}
    </div>
    <button type="button" class="view-switch plate" aria-pressed={settings.isometric} aria-busy={settings.isometric && !iso && !isoFailed}
      aria-label="Isometric view" title={settings.isometric ? 'Switch to the flat map' : 'Switch to the isometric view'} onclick={switchView}>
      <PixelSprite name="isometric" scale={1.6} />
    </button>
    <div class="zoom plate" role="group" aria-label="Map zoom controls">
      <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onclick={() => magnify(zoom / 1.3)}>−</button>
      <button type="button" aria-label="Recenter board" title="Recenter board" onclick={reset}><PixelSprite name="compass" scale={1.4} /></button>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 3.5} onclick={() => magnify(zoom * 1.3)}>+</button>
    </div>
  </div>
</div>

<style>
  .board-frame { --sea: color-mix(in srgb, var(--px-deep) 62%, var(--px-ocean)); position: absolute; inset: 0; isolation: isolate; overflow: hidden; background: var(--sea); }
  .viewport { position: absolute; inset: 0; touch-action: none; overflow: hidden; cursor: grab; }
  .viewport:active { cursor: grabbing; }
  .viewport:focus-visible { outline-offset: -6px; }
  .board-svg { position: relative; display: block; width: 100%; height: 100%; user-select: none; }
  /* Changing views swings the camera: down to the horizon, or back up overhead. */
  .tilted { animation: look-down 460ms steps(14, end) backwards; }
  .isometric .tilted { animation-name: look-across; }
  @keyframes look-down { from { transform: scaleY(.58); opacity: .2; } }
  @keyframes look-across { from { transform: scaleY(1.6); opacity: 0; } }
  .shallow { fill: none; stroke: color-mix(in srgb, var(--px-foam) var(--mix), var(--sea)); stroke-linejoin: miter; }
  /* Evening: the last rose light on the water, fading into navy with mossy shallows. */
  .evening {
    --sea: #17303a; --px-foam: #b9c79a;
    background: radial-gradient(ellipse 2400px 105% at 50% -12%, var(--evening-sea));
  }
  .evening .coast { --px-foam: #6d8470; --px-surf: #2c5248; }
  .evening .shallows { opacity: .3; }
  .evening .shallow { stroke: color-mix(in srgb, #7f9a6a calc(var(--mix) * 1.6), #2f4a40); }
  .evening .waves { mix-blend-mode: soft-light; }
  .evening :global(.window) { fill: #ffd873; animation: none; }
  .long-shadows { fill: #1c1a2e; opacity: .36; pointer-events: none; }
  .glitter {
    position: absolute; inset: 0; z-index: 0; pointer-events: none;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='72' shape-rendering='crispEdges'%3E%3Cpath fill='%23f3b49a' d='M6 6h14v2H6zM52 14h22v2H52zM96 4h10v2H96zM28 26h18v2H28zM80 32h26v2H80zM4 42h12v2H4zM56 48h16v2H56zM100 56h12v2h-12zM22 62h24v2H22z'/%3E%3C/svg%3E");
    mask-image: radial-gradient(ellipse 46% 100% at 50% 0, #000 20%, #000a 50%, transparent);
    animation: glitter 3.6s steps(4, end) infinite;
  }
  @keyframes glitter { 0%, 100% { opacity: .6; } 50% { opacity: .3; background-position: 6px 0; } }
  .waves { animation: tide 7.2s steps(18, end) infinite; }
  @keyframes tide {
    0%, 100% { opacity: 0; }
    22%, 76% { opacity: 1; }
    100% { transform: translateX(-36px); }
  }
  .dimmed-piece { opacity: .42; }
  .presence-road, .presence-building { stroke: var(--px-ivory); filter: drop-shadow(0 0 2px var(--px-ink)); pointer-events: none; }
  .presence-road { stroke-width: 16; stroke-linecap: round; }
  .presence-building { fill: #17232a70; stroke-width: 3; }
  .spot { cursor: pointer; outline: none; }
  .spot :global(.ghost), .road-preview { opacity: 0; pointer-events: none; }
  .spot:is(:hover, :focus-visible) :global(.ghost), .spot:is(:hover, :focus-visible) .road-preview { opacity: .9; }
  .vertex-dot { fill: var(--px-ivory); stroke: var(--px-bark); stroke-width: 2; animation: pixel-pulse 1.2s steps(2, end) infinite; shape-rendering: crispEdges; }
  .vertex-spot:is(:hover, :focus-visible) .vertex-dot { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 6; }
  .port-spot .vertex-dot { fill: none; stroke: var(--px-ivory); stroke-width: 1; }
  .port-spot:is(:hover, :focus-visible) .vertex-dot { fill: none; stroke: var(--px-gold); stroke-width: 2; }
  .road-dots { stroke: var(--px-ivory); stroke-width: 6; stroke-dasharray: 5 5; animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .road-spot:focus-visible .road-dots { stroke-width: 15; }
  .robber-spot use { fill: #f5ce7015; stroke: var(--px-gold); stroke-width: 3; stroke-dasharray: 5 5; }
  .robber-spot:is(:hover, :focus-visible) use { fill: #f5ce7044; stroke-width: 6; stroke-dasharray: none; }
  .robber-spot use { animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .robber, .harvest-light, .ambient { pointer-events: none; }
  :global(.robber-idle) { filter: var(--robber-glow); animation: pixel-bob .8s steps(2, end) infinite; }
  /* The robber strides across the island in three bounds and lands with a violet shock. */
  .stride { animation: robber-stride 660ms steps(15, end) both; }
  .hop { animation: robber-bound 660ms steps(3, end) both; }
  @keyframes robber-stride { from { transform: translate(var(--dx), var(--dy)); } to { transform: none; } }
  @keyframes robber-bound { 0%, 34%, 67%, 100% { translate: 0 0; } 17%, 50% { translate: 0 -24px; } 84% { translate: 0 -34px; } }
  .robber-impact { fill: var(--px-arcane); stroke: var(--px-arcane-glow); stroke-width: 5; animation: robber-impact 560ms 620ms steps(7, end) both; }
  @keyframes robber-impact { from { opacity: 0; scale: .5; } 20% { opacity: .7; } to { opacity: 0; scale: 1.16; } }
  /* His tile was rolled: he stamps his feet and nothing is produced. */
  .guarding { animation: guard 480ms steps(2, end) 2; }
  @keyframes guard { 25% { translate: -4px -5px; } 50% { translate: 0 0; } 75% { translate: 4px -5px; } }
  .harvest-light { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 5; animation: harvest-flash .95s steps(5, end) both; }
  @keyframes harvest-flash { 0%, 65% { opacity: 0; } 35% { opacity: .64; } 100% { opacity: .12; } }
  .cheer { animation: cheer 420ms 120ms steps(3, end) 2; }
  @keyframes cheer { 50% { translate: 0 -9px; } }
  .build-smoke { animation: smoke-left .6s 220ms steps(6, end) both; }
  .build-smoke.right { animation-name: smoke-right; }
  @keyframes smoke-left { from { opacity: 0; } 15% { opacity: 1; } to { translate: -20px -12px; opacity: 0; } }
  @keyframes smoke-right { from { opacity: 0; } 15% { opacity: 1; } to { translate: 20px -12px; opacity: 0; } }
  /* Three rings in the builder's colour, so a rival's move is easy to spot. */
  .build-ring { fill: none; stroke: var(--px-piece-light); stroke-width: 4; animation: build-ring 520ms 220ms steps(8, end) 3 both; }
  @keyframes build-ring { from { opacity: 1; scale: .35; } to { opacity: 0; scale: 1.5; } }
  .tile-intro { animation: tile-drop 380ms steps(7, end) backwards; animation-delay: calc(var(--order) * 850ms); }
  @keyframes tile-drop { from { translate: 0 -90px; opacity: 0; } 70% { translate: 0 5px; opacity: 1; } }
  /* Tiles land on open water first; then the shore, harbors and robber appear around them. */
  .coast-intro { animation: surface 400ms 1000ms steps(4, end) backwards; }
  .harbor-intro, .robber-intro { animation: surface 400ms 1250ms steps(4, end) backwards; }
  @keyframes surface { from { opacity: 0; } }
  .ambient rect { animation: leaves 4.8s steps(6, end) infinite; }
  @keyframes leaves { 0%, 100% { opacity: 0; } 25%, 70% { opacity: .8; } to { transform: translate(24px, -28px); } }
  .map-tools { position: absolute; right: 16px; bottom: calc(var(--inset-bottom) + 30px); z-index: var(--z-controls); display: flex; align-items: center; gap: 12px; pointer-events: none; }
  .map-caption { display: grid; justify-items: end; text-align: right; gap: 3px; color: var(--px-ivory); font: 700 10px var(--font-label); letter-spacing: .12em; text-shadow: 0 1px var(--px-ink), 0 0 3px var(--sea); }
  .map-caption span { white-space: nowrap; }
  .map-caption small { max-width: 128px; text-wrap: balance; color: var(--px-foam); font: 600 11px var(--font-body); letter-spacing: 0; }
  .view-switch { display: grid; place-items: center; width: 40px; height: 36px; color: var(--text); pointer-events: auto; }
  .view-switch:hover { background: var(--panel-3); }
  .view-switch[aria-pressed='true'] { background: var(--px-bark); box-shadow: inset 0 0 0 2px var(--px-gold), var(--plate-edge), var(--plate-drop); }
  .view-switch[aria-busy='true'] { animation: pixel-pulse .8s steps(2, end) infinite; }
  /* Clouds and signs pass behind the caption, so its letters get a firm outline. */
  .isometric .map-caption { text-shadow: 1px 0 var(--px-ink), -1px 0 var(--px-ink), 0 1px var(--px-ink), 0 -1px var(--px-ink), 1px 1px var(--px-ink), -1px -1px var(--px-ink), 0 0 4px var(--px-ink), 0 0 6px var(--px-ink); }
  .isometric .map-caption small { color: var(--px-ivory); }
  .zoom { display: flex; pointer-events: auto; }
  .zoom button { display: grid; place-items: center; width: 38px; height: 36px; color: var(--text); font: 800 18px/1 var(--font-label); }
  .zoom button + button { border-left: 2px solid var(--px-ink); }
  .zoom button:hover:not(:disabled) { background: var(--panel-3); }
  .touch-hint { display: none; }
  @media (pointer: coarse) {
    .mouse-hint { display: none; }
    .touch-hint { display: block; }
    .zoom button { width: 44px; height: 42px; }
    .view-switch { width: 46px; height: 42px; }
  }
  /* Global rules already stop the animations; these hide what only exists to move. */
  :global([data-motion='reduced']) :is(.ambient, .build-smoke, .build-ring, .robber-impact) { display: none; }
  :global([data-motion='reduced']) .harvest-light { opacity: .3; }
  @media (prefers-reduced-motion: reduce) {
    .ambient, .build-smoke, .build-ring, .robber-impact { display: none; }
    .harvest-light { opacity: .3; }
  }
  @media (max-width: 1040px) {
    .map-tools { right: 10px; bottom: calc(var(--inset-bottom) + 26px); }
  }
  /* The smallest phones have no spare sea for a label. */
  @media (max-width: 350px) {
    .map-caption { display: none; }
  }
</style>
