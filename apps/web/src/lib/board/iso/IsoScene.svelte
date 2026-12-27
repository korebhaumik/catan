<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Building, Edge, EdgeId, GameEvent, GameView, Hex, HexId, PlayerColor, PlayerId, Port, VertexId } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import { pieceMarks, pieceStyle } from '$lib/sprites/pieces';
  import { getSettings } from '$lib/ui/settings.svelte';
  import { BOARD_RADIUS } from '../viewport';
  import { ISO_PIXEL, isoArt, type TimeOfDay } from './art';
  import IsoHarbor from './IsoHarbor.svelte';
  import IsoSprite from './IsoSprite.svelte';
  import IsoToken from './IsoToken.svelte';
  import { picture } from './sharp.svelte';
  import { SCENE_SHIFT, SEA_DROP, TILT, dockPosition, harborSide, project, roadWay } from './projection';
  import { COTTAGE_CHIMNEY, MILL_AXLE, MILL_TILE, chimney, tileArt } from './scenery';

  type Point = { x: number; y: number };

  let { time, map, board, players, myColor, mode, vertices, edges, robberHexes, position, robber, robberBlocks, production, rolledTiles, producing, built,
    highlightedPlayerId, dropOrder, entrance, plainSea, clicked, activate, onVertex, onEdge, onHex }: {
    time: TimeOfDay;
    map: { hexes: Hex[]; hexById: Record<HexId, Hex>; ports: Port[]; edges: Record<EdgeId, Edge> };
    board: GameView['board'];
    players: Map<PlayerId, { name: string; color: PlayerColor }>;
    myColor: PlayerColor;
    mode: 'idle' | 'settlement' | 'road' | 'city' | 'robber';
    vertices: readonly VertexId[];
    edges: readonly EdgeId[];
    robberHexes: ReadonlySet<HexId>;
    /** A corner's place on the flat board. */
    position: (id: VertexId) => Point;
    robber: { x: number; y: number; dx: number; dy: number; moved: boolean } | undefined;
    /** The robber's own number was rolled. */
    robberBlocks: boolean;
    production: GameEvent | null;
    rolledTiles: readonly Hex[];
    producing: ReadonlySet<VertexId>;
    built: GameEvent | null;
    highlightedPlayerId: PlayerId | null;
    dropOrder: ReadonlyMap<HexId, number>;
    /** Raise the island out of the sea when the scene first appears. */
    entrance: boolean;
    /** Draw a simple sea here because the animated one is unavailable. */
    plainSea: boolean;
    clicked: (event: MouseEvent, action: () => void) => void;
    activate: (event: KeyboardEvent, action: () => void) => void;
    onVertex: (id: VertexId) => void;
    onEdge: (id: EdgeId) => void;
    onHex: (id: HexId) => void;
  } = $props();

  // The entrance holds back everything that stands on the island. End it once it has played, or each
  // new building, marker and robber move of the game would wait for it again.
  const ENTRANCE_MS = 1400;
  let arriving = $state(untrack(() => entrance));
  onMount(() => {
    const timer = setTimeout(() => arriving = false, ENTRANCE_MS);
    return () => clearTimeout(timer);
  });

  const settings = getSettings();
  const R = BOARD_RADIUS;
  const half = Math.sqrt(3) * R / 2;
  const outline = [[0, -R], [half, -R / 2], [half, R / 2], [0, R], [-half, R / 2], [-half, -R / 2]].map(([x, y]) => `${x},${y! * TILT}`).join(' ');
  /** A column of light standing on a tile. */
  const beam = `M${-half} ${-R / 2 * TILT}V${R / 2 * TILT}L0 ${R * TILT}L${half} ${R / 2 * TILT}V${-R / 2 * TILT}L${half} -150H${-half}Z`;
  const motes = Array.from({ length: 9 }, (_, i) => ({ x: (i * 37 % 86) - 43, y: (i * 23 % 44) - 22, delay: i * 70 }));

  const center = (hex: Hex) => project({ x: hex.x * R, y: hex.y * R });
  const corner = (id: VertexId) => project(position(id));
  /** A player's buildings and roads glow in unison, each player at their own point in the cycle. */
  const glow = (owner: PlayerId) => `--glow:${-450 * Math.max(0, [...players.keys()].indexOf(owner))}ms`;
  const color = (id: PlayerId) => players.get(id)?.color ?? 'red';

  // Far rows first, so nearer tiles overlap the ones behind.
  const tiles = $derived([...map.hexes].sort((a, b) => a.y - b.y).map((hex) => ({ hex, art: tileArt(hex), at: center(hex) })));

  const harbors = $derived(map.ports.map((port) => {
    const edge = map.edges[port.edgeId]!;
    const land = map.hexById[edge.hexes[0]!]!;
    const [a, b] = [position(edge.v1), position(edge.v2)];
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const side = harborSide({ x: land.x * R, y: land.y * R }, middle);
    const dock = project(dockPosition(middle, side));
    const claimed = port.vertices.find((id) => board.buildings[id]);
    const building = claimed ? board.buildings[claimed] : undefined;
    return {
      port, side, at: { x: dock.x, y: dock.y + SEA_DROP },
      claim: building ? { color: color(building.playerId), kind: building.kind, placing: built?.data?.vertexId === claimed } : undefined,
    };
  }).sort((a, b) => a.at.y - b.at.y));

  /** Each player's roads and joints, outlined together so no seam shows where two pieces meet. */
  const networks = $derived.by(() => {
    const byOwner = new Map<PlayerId, { key: string; rim: string; place: string; laid: boolean }[]>();
    for (const item of standing) {
      if (item.kind !== 'road' && item.kind !== 'joint') continue;
      const art = isoArt(item.kind === 'road' ? `road-${item.way}` : 'joint', time);
      if (!art?.rim) continue;
      const place = `translate(${item.at.x + art.left} ${item.at.y + art.top}) scale(${ISO_PIXEL})`;
      const laid = item.kind === 'road' && built?.data?.edgeId === item.id;
      byOwner.set(item.owner, [...byOwner.get(item.owner) ?? [], { key: item.key, rim: art.rim, place, laid }]);
    }
    return [...byOwner];
  });

  type Standing = { key: string; depth: number } & (
    | { kind: 'crown'; art: string; at: Point; order: number; hex: Hex }
    | { kind: 'road'; id: EdgeId; owner: PlayerId; at: Point; way: string }
    | { kind: 'joint'; owner: PlayerId; at: Point }
    | { kind: 'building'; id: VertexId; building: Building; at: Point }
    | { kind: 'token'; hex: Hex; at: Point }
    | { kind: 'robber'; at: Point }
  );

  /** How far in front of its corner a building stands when sorting. */
  const BUILDING_DEPTH = 14;
  // Everything that stands on the ground, sorted from far to near.
  const standing = $derived.by(() => {
    const items: Standing[] = [];
    for (const { hex, art, at } of tiles) {
      // Scenery along a tile's far edges belongs in front of the roads behind it.
      items.push({ kind: 'crown', key: `crown:${hex.id}`, depth: at.y - 40 * TILT, art, at, order: dropOrder.get(hex.id) ?? 0, hex });
      // A number stays in front of a city on the tile's near corner, which would otherwise hide it.
      if (hex.token !== null) items.push({ kind: 'token', key: `token:${hex.id}`, depth: at.y + R * TILT + 16, hex, at });
    }
    const joints = new Map<VertexId, PlayerId[]>();
    for (const [id, owner] of Object.entries(board.roads)) {
      const { v1, v2 } = map.edges[id]!;
      const a = corner(v1), b = corner(v2);
      const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // An upright road starts under the building on its far corner, so it is drawn just before that building.
      items.push({ kind: 'road', key: `road:${id}`, depth: Math.min(at.y, Math.min(a.y, b.y) + BUILDING_DEPTH - 1), id, owner, at, way: roadWay(a, b) });
      for (const end of [v1, v2]) joints.set(end, [...joints.get(end) ?? [], owner]);
    }
    for (const [id, owners] of joints) {
      const owner = owners.find((each, index) => owners.indexOf(each) !== index);
      if (owner && !board.buildings[id]) items.push({ kind: 'joint', key: `joint:${id}`, depth: corner(id).y + 12, owner, at: corner(id) });
    }
    for (const [id, building] of Object.entries(board.buildings)) {
      items.push({ kind: 'building', key: `building:${id}`, depth: corner(id).y + BUILDING_DEPTH, id, building, at: corner(id) });
    }
    if (robber) {
      const at = project(robber);
      items.push({ kind: 'robber', key: `robber:${robber.x},${robber.y}`, depth: at.y + 1, at });
    }
    return items.sort((a, b) => a.depth - b.depth);
  });

  const faded = (owner: PlayerId) => highlightedPlayerId !== null && owner !== highlightedPlayerId;
  const mill = $derived(picture('sails', time));
  const builtAt = $derived.by(() => {
    const vertexId = built?.data?.vertexId, edgeId = built?.data?.edgeId;
    const edge = typeof edgeId === 'string' ? map.edges[edgeId] : undefined;
    if (edge) { const a = corner(edge.v1), b = corner(edge.v2); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    return typeof vertexId === 'string' ? corner(vertexId) : null;
  });
  const robberTile = $derived(map.hexById[board.robberHex]);
  /** The robber stands beside a number, never over it, and in the middle of a tile without one. */
  const seat = (hex: Hex | undefined) => hex && hex.token !== null ? 'translate(-34 8)' : 'translate(0 6)';
</script>

{#snippet smoke(x: number, y: number, late = 0)}
  <g class="smoke" transform={`translate(${x} ${y})`} aria-hidden="true">
    <path class="puff" d="M-2 0h1v-1h3v1h1v2H2v1h-3V2h-1Z" />
    <path class="puff second" style:animation-delay={`${-.8 - late}s`} d="M-2 0h1v-1h3v1h1v2H2v1h-3V2h-1Z" />
  </g>
{/snippet}

<defs>
  <polygon id="iso-hex" points={outline} />
  <linearGradient id="harvest-beam" x1="0" y1="1" x2="0" y2="0">
    <stop offset="0" stop-color="#ffe08a" stop-opacity=".85" /><stop offset=".45" stop-color="#ffd36b" stop-opacity=".34" /><stop offset="1" stop-color="#ffd36b" stop-opacity="0" />
  </linearGradient>
  <radialGradient id="robber-aura"><stop offset=".3" stop-color="#d7a8ff" stop-opacity=".28" /><stop offset="1" stop-color="#9a63c9" stop-opacity="0" /></radialGradient>
  <radialGradient id="robber-haze"><stop offset="0" stop-color="#9a63c9" stop-opacity=".75" /><stop offset="1" stop-color="#1d1229" stop-opacity="0" /></radialGradient>
</defs>

<g class="iso-scene" class:arriving class:evening={time === 'evening'} transform={`translate(0 ${SCENE_SHIFT})`}>
  {#if plainSea}
    <g class="shallows" transform={`translate(0 ${SEA_DROP})`} aria-hidden="true" pointer-events="none">
      {#each [[120, .10], [72, .16], [34, .28], [12, .8]] as const as [width, opacity] (width)}
        {#each tiles as { hex, at } (hex.id)}<use href="#iso-hex" x={at.x} y={at.y} stroke-width={width} {opacity} />{/each}
      {/each}
    </g>
  {/if}

  {#each tiles as { hex, art, at } (hex.id)}
    {@const lit = rolledTiles.includes(hex) && production !== null}
    {@const blocked = hex.id === board.robberHex}
    <g class="tile" style:--order={dropOrder.get(hex.id)}>
      <g class="hex-tile" class:harvested={lit} class:blocked transform={`translate(${at.x} ${at.y})`}>
        <title>{hex.terrain}{hex.token !== null ? ` · ${hex.token}` : ''}{blocked ? ' · blocked by the robber' : ''}</title>
        <g class="land"><IsoSprite name={art} {time} /></g>
        {#if blocked}<use class="curse-edge" href="#iso-hex" transform="scale(.93)" />{/if}
        <rect data-anchor={`hex:${hex.id}`} x="-18" y="-18" width="36" height="32" fill="none" pointer-events="none" />
      </g>
    </g>
  {/each}

  <g class="late">
    {#each harbors as { port, side, at, claim } (port.id)}
      <g transform={`translate(${at.x} ${at.y})`}><IsoHarbor part="dock" {side} ratio={port.ratio} resource={port.resource} {time} {claim} /></g>
    {/each}
  </g>

  <!-- Under every road, so a neighbor covers the outline where they join. The group glows as one, or overlaps would show. -->
  <g class="late" pointer-events="none" aria-hidden="true">
    {#each networks as [owner, pieces] (owner)}
      <g class="network" class:faded={faded(owner)}>
        <g class="network-edge">{#each pieces as { key, rim, place, laid } (key)}<g class:laid><path d={rim} transform={place} /></g>{/each}</g>
        <g class="network-rim" data-quick-loop style={glow(owner)}>{#each pieces as { key, rim, place, laid } (key)}<g class:laid><path d={rim} transform={place} /></g>{/each}</g>
      </g>
    {/each}
  </g>

  {#each standing as item (item.key)}
    {#if item.kind === 'crown'}
      <g class="tile" style:--order={item.order} pointer-events="none">
        <g class:harvested={production !== null && rolledTiles.includes(item.hex)} class:blocked={item.hex.id === board.robberHex} transform={`translate(${item.at.x} ${item.at.y})`}>
          <g class="land"><IsoSprite name={`${item.art}-crown`} {time} /></g>
          {#if item.art === MILL_TILE && mill}
            <svg x={MILL_AXLE.x - mill.height / 2} y={MILL_AXLE.y - mill.height / 2} width={mill.height} height={mill.height} overflow="hidden" aria-hidden="true">
              <image class="sails" href={mill.href} width={mill.width} height={mill.height} style:--strip={`${-mill.width}px`} preserveAspectRatio="none" />
            </svg>
          {/if}
          {#if chimney(item.art) && item.hex.id !== board.robberHex}{@render smoke(chimney(item.art)!.x, chimney(item.art)!.y, item.order)}{/if}
        </g>
      </g>
    {:else if item.kind === 'road'}
      <g class="late" pointer-events="none">
        <g class:faded={faded(item.owner)} style={pieceStyle(color(item.owner))} transform={`translate(${item.at.x} ${item.at.y})`}>
          <g class:laid={built?.data?.edgeId === item.id} class:chosen={item.owner === highlightedPlayerId}>
            <IsoSprite name={`road-${item.way}`} {time} />
            {#if settings.patterns}<path class="mark" d={pieceMarks[color(item.owner)]} transform="translate(0 -3)" />{/if}
          </g>
        </g>
      </g>
    {:else if item.kind === 'joint'}
      <g class="late" class:faded={faded(item.owner)} style={pieceStyle(color(item.owner))} transform={`translate(${item.at.x} ${item.at.y})`} pointer-events="none">
        <IsoSprite name="joint" {time} />
      </g>
    {:else if item.kind === 'building'}
      {@const { building } = item}
      {@const city = building.kind === 'city'}
      <g class="late">
        <g class="building" class:faded={faded(building.playerId)} class:cheer={producing.has(item.id)}>
          <g style={`${pieceStyle(color(building.playerId))};${glow(building.playerId)}`} transform={`translate(${item.at.x} ${item.at.y})`}>
            <title>{players.get(building.playerId)?.name} · {building.kind}</title>
            {#if building.playerId === highlightedPlayerId}<ellipse class="presence" rx={city ? 27 : 19} ry={city ? 15.6 : 11} />{/if}
            {#key building.kind}
              <g class:dropped={built?.data?.vertexId === item.id}>
                <IsoSprite name={building.kind} {time} outlined />
                {#if settings.patterns}<path class="mark" d={pieceMarks[color(building.playerId)]} transform={city ? 'translate(2 -22) scale(1.4)' : 'translate(1 -14) scale(1.4)'} />{/if}
                {#if !city}{@render smoke(COTTAGE_CHIMNEY.x, COTTAGE_CHIMNEY.y)}{/if}
              </g>
            {/key}
          </g>
        </g>
      </g>
    {:else if item.kind === 'token' && item.hex.token !== null}
      <g class="late" transform={`translate(${item.at.x} ${item.at.y - 9})`}>
        <IsoToken token={item.hex.token} blocked={item.hex.id === board.robberHex} rolled={production !== null && rolledTiles.includes(item.hex)} />
      </g>
    {:else if item.kind === 'robber' && robber}
      <g class="late robber" transform={`translate(${item.at.x} ${item.at.y})`} pointer-events="none">
        <ellipse class="haze" rx="46" ry="26" fill="url(#robber-haze)" />
        {#if robber.moved}<use class="robber-impact" href="#iso-hex" />{/if}
        <g class:stride={robber.moved} style={`--dx:${robber.dx}px;--dy:${robber.dy * TILT}px`}>
          <g class:hop={robber.moved} class:guarding={robberBlocks}><g transform={seat(robberTile)}>
            <ellipse class="aura" data-quick-loop cy="-10" rx="32" ry="34" fill="url(#robber-aura)" />
            <g class="robber-idle" role="img" aria-label="Robber"><IsoSprite name="robber" {time} outlined /></g>
          </g></g>
        </g>
      </g>
    {/if}
  {/each}

  <g class="late">
    {#each harbors as { port, side, at, claim } (port.id)}
      <g transform={`translate(${at.x} ${at.y})`}><IsoHarbor part="sign" {side} ratio={port.ratio} resource={port.resource} {time} {claim} patterned={settings.patterns} /></g>
    {/each}
  </g>

  {#if production}
    {#key production.seq}
      {#each rolledTiles as hex (hex.id)}
        <g class="harvest" transform={`translate(${center(hex).x} ${center(hex).y})`} aria-hidden="true">
          <use href="#iso-hex" class="harvest-floor" />
          <path class="harvest-beam" d={beam} fill="url(#harvest-beam)" />
          {#each motes as mote, i (i)}<rect class="mote" x={mote.x} y={mote.y} width="3" height="3" style:animation-delay={`${mote.delay}ms`} />{/each}
        </g>
      {/each}
    {/key}
  {/if}

  {#if built && builtAt}
    {#key built.seq}
      <g transform={`translate(${builtAt.x} ${builtAt.y})`} pointer-events="none" aria-hidden="true" style={pieceStyle(color(built.playerId ?? ''))}>
        <ellipse class="build-ring" rx="34" ry="19.6" />
        {#each [[-1, 0], [1, 0], [-.7, 1], [.7, 1]] as const as [dx, dy], i (i)}
          <g class="dust" style={`--dx:${dx * 26}px;--dy:${dy * 9 - 8}px`}><PixelSprite name="smoke" scale={1.6} x={-7} y={-6} /></g>
        {/each}
      </g>
    {/key}
  {/if}

  {#each map.hexes.filter((hex) => robberHexes.has(hex.id)) as hex (hex.id)}
    {@const at = center(hex)}
    <g transform={`translate(${at.x} ${at.y})`} class="spot robber-spot" role="button" tabindex="0"
      aria-label={`Move robber to ${hex.terrain}${hex.token ? ` ${hex.token}` : ''}`}
      onclick={(event) => clicked(event, () => onHex(hex.id))} onkeydown={(event) => activate(event, () => onHex(hex.id))}>
      <use class="target-bed" href="#iso-hex" transform="scale(.92)" />
      <use class="target" href="#iso-hex" transform="scale(.92)" />
      <g class="ghost" transform={seat(hex)}><IsoSprite name="robber" {time} /></g>
    </g>
  {/each}

  {#each edges as edgeId (edgeId)}
    {@const edge = map.edges[edgeId]!}
    {@const a = corner(edge.v1)}
    {@const b = corner(edge.v2)}
    <g class="spot road-spot" style={pieceStyle(myColor)} role="button" tabindex="0" aria-label={`Build road at ${edgeId}`}
      onclick={(event) => clicked(event, () => onEdge(edgeId))} onkeydown={(event) => activate(event, () => onEdge(edgeId))}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" stroke-width="22" />
      <line class="road-bed" x1={a.x + (b.x - a.x) * .16} y1={a.y + (b.y - a.y) * .16} x2={a.x + (b.x - a.x) * .84} y2={a.y + (b.y - a.y) * .84} />
      <line class="road-dots" x1={a.x + (b.x - a.x) * .16} y1={a.y + (b.y - a.y) * .16} x2={a.x + (b.x - a.x) * .84} y2={a.y + (b.y - a.y) * .84} />
      <g class="ghost" transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}><IsoSprite name={`road-${roadWay(a, b)}`} {time} /></g>
    </g>
  {/each}

  <g class="late">
    {#each vertices as vertexId (vertexId)}
      {@const at = corner(vertexId)}
      <g class="spot vertex-spot" transform={`translate(${at.x} ${at.y})`} style={pieceStyle(myColor)} role="button" tabindex="0"
        aria-label={`Place ${mode === 'city' ? 'city' : 'settlement'} at ${vertexId}`}
        onclick={(event) => clicked(event, () => onVertex(vertexId))} onkeydown={(event) => activate(event, () => onVertex(vertexId))}>
        <rect x="-15" y="-15" width="30" height="27" fill="transparent" />
        {#if mode === 'city'}
          <ellipse class="upgrade-ring" rx="25" ry="14.5" />
        {:else}
          <path class="vertex-dot" d="M-4 -4h8v1h3v2h2v2H7v2H4v1H-4V3h-3V1h-2v-2h2v-2h3Z" />
        {/if}
        <g class="ghost"><IsoSprite name={mode === 'city' ? 'city' : 'settlement'} {time} /></g>
      </g>
    {/each}
  </g>
</g>

<style>
  .shallows use { fill: none; stroke: var(--px-foam); stroke-linejoin: round; }

  /* The island rises out of the sea from its middle, then roads, buildings and harbors settle on it. */
  .arriving .tile { animation: rise 620ms cubic-bezier(.2, .9, .3, 1.25) backwards; animation-delay: calc(var(--order) * 620ms); }
  .arriving .late { animation: appear 320ms 980ms steps(5, end) backwards; }
  @keyframes rise { from { transform: translateY(84px); opacity: 0; } 45% { opacity: 1; } }
  @keyframes appear { from { opacity: 0; translate: 0 -10px; } }

  /* Dark and purplish, but light enough to still tell the terrain. */
  .blocked .land { filter: saturate(.4) sepia(.5) hue-rotate(222deg) brightness(.5); }
  .curse-edge { fill: none; stroke: var(--px-arcane); stroke-width: 2; opacity: .7; animation: ember 2.4s steps(3, end) infinite; pointer-events: none; }
  @keyframes ember { 50% { opacity: .25; } }

  .sails { animation: turn 2.4s steps(6, end) infinite; }
  @keyframes turn { to { transform: translateX(var(--strip)); } }
  .smoke { pointer-events: none; }
  .puff { fill: #e9ece4; animation: drift 1.6s steps(4, end) infinite; }
  .evening .puff { fill: #d9a9a2; }
  @keyframes drift { from { opacity: .8; } to { transform: translate(6px, -15px) scale(1.7); opacity: 0; } }

  /* The same rim as on buildings (`IsoSprite.svelte`), one per road network. */
  .network-rim { fill: var(--px-ivory); shape-rendering: crispEdges; opacity: .72; animation: rim-glow 1.4s ease-in-out infinite alternate; animation-delay: var(--glow, 0ms); }
  .network-edge { fill: none; stroke: var(--px-ink); stroke-width: 3; opacity: .45; }
  .faded { opacity: .36; }
  .chosen { filter: brightness(1.18) drop-shadow(0 0 1.5px var(--px-ivory)); }
  .presence { fill: #fff0cc38; stroke: var(--px-ivory); stroke-width: 2.5; }
  .mark { fill: var(--px-ink); stroke: #fff0ccb0; stroke-width: .5; }
  .cheer { animation: cheer 420ms 120ms steps(4, end) 2; }
  @keyframes cheer { 50% { transform: translateY(-10px); } }
  .dropped { animation: drop 560ms steps(12, end) both; }
  @keyframes drop {
    from { transform: translateY(-120px); opacity: 0; animation-timing-function: cubic-bezier(.6, 0, 1, .7); }
    30% { opacity: 1; }
    56% { transform: translateY(0); }
    72% { transform: translateY(-9px); }
    88% { transform: translateY(0); }
  }
  .laid { animation: lay 420ms steps(9, end) both; }
  @keyframes lay { from { transform: translateY(-46px); opacity: 0; } 62% { transform: translateY(0); opacity: 1; } 80% { transform: translateY(-4px); } }

  .robber-idle { animation: lurk 1.6s steps(2, end) infinite; }
  @keyframes lurk { 50% { transform: translateY(-1.6px); } }
  /* His own violet version of the glow around players' pieces. */
  .robber { --rim: rgb(236 210 255 / .6); }
  .aura { opacity: .6; animation: rim-glow 1.4s ease-in-out infinite alternate; }
  .haze { animation: ember 2.4s steps(3, end) infinite; }
  .stride { animation: stride 700ms steps(18, end) both; }
  .hop { animation: bound 700ms steps(18, end) both; }
  @keyframes stride { from { transform: translate(var(--dx), var(--dy)); } }
  @keyframes bound { 0%, 34%, 67%, 100% { transform: translateY(0); } 17%, 50% { transform: translateY(-26px); } 84% { transform: translateY(-38px); } }
  /* His tile was rolled: he stamps his feet and nothing is produced. */
  .guarding { animation: guard 480ms steps(2, end) 2; }
  @keyframes guard { 25% { transform: translate(-4px, -6px); } 50% { transform: none; } 75% { transform: translate(4px, -6px); } }
  .robber-impact { fill: var(--px-arcane); stroke: var(--px-arcane-glow); stroke-width: 4; animation: impact 560ms 660ms steps(8, end) both; }
  @keyframes impact { from { opacity: 0; transform: scale(.4); } 20% { opacity: .75; } to { opacity: 0; transform: scale(1.25); } }

  /* A producing tile hops and throws a shaft of golden light into the sky. */
  .harvested > .land { animation: hop 460ms steps(8, end) 2; }
  @keyframes hop { 45% { transform: translateY(-9px); } }
  .harvest { pointer-events: none; mix-blend-mode: screen; }
  .harvest-floor { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 3; animation: flash 1.1s steps(9, end) both; }
  @keyframes flash { 0%, 100% { opacity: 0; } 30% { opacity: .6; } 70% { opacity: .22; } }
  .harvest-beam { transform-origin: 0 36px; animation: beam 1.15s steps(12, end) both; }
  @keyframes beam { from { opacity: 0; transform: scaleY(.1); } 30% { opacity: 1; transform: none; } 70% { opacity: .75; } to { opacity: 0; transform: scaleX(.86); } }
  .mote { fill: #fff3c2; animation: mote 900ms steps(9, end) both; }
  @keyframes mote { from { opacity: 0; } 20% { opacity: 1; } to { opacity: 0; transform: translateY(-104px); } }

  .build-ring { fill: none; stroke: var(--px-piece-light); stroke-width: 4; animation: ring 560ms 300ms steps(9, end) 3 both; }
  @keyframes ring { from { opacity: 1; transform: scale(.3); } to { opacity: 0; transform: scale(1.5); } }
  .dust { animation: dust 620ms 300ms steps(7, end) both; }
  @keyframes dust { from { opacity: 0; } 15% { opacity: .95; } to { transform: translate(var(--dx), var(--dy)); opacity: 0; } }

  .spot { cursor: pointer; outline: none; }
  .ghost { opacity: 0; pointer-events: none; }
  .spot:is(:hover, :focus-visible) .ghost { opacity: .94; }
  .vertex-dot { fill: var(--px-ivory); stroke: var(--px-bark); stroke-width: 1.5; animation: pixel-pulse 1.2s steps(2, end) infinite; shape-rendering: crispEdges; }
  .vertex-spot:is(:hover, :focus-visible) .vertex-dot { fill: var(--px-gold); stroke: var(--px-ivory); stroke-width: 5; }
  .upgrade-ring { fill: #f5ce7030; stroke: var(--px-gold); stroke-width: 3; animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .road-bed { stroke: var(--px-bark); stroke-width: 9; opacity: .85; }
  .road-dots { stroke: var(--px-ivory); stroke-width: 4.5; stroke-dasharray: 5 4; animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .road-spot:focus-visible .road-bed { stroke: var(--px-gold); stroke-width: 13; opacity: 1; }
  .target-bed { fill: none; stroke: var(--px-ink); stroke-width: 5.5; opacity: .6; }
  .target { fill: #f5ce7026; stroke: var(--px-gold); stroke-width: 3; stroke-dasharray: 6 4; animation: pixel-pulse 1.2s steps(2, end) infinite; }
  .robber-spot:is(:hover, :focus-visible) .target { fill: #f5ce7038; stroke-width: 5; stroke-dasharray: none; }

  :global([data-motion='reduced']) :is(.smoke, .dust, .build-ring, .robber-impact, .mote, .harvest-beam) { display: none; }
  :global([data-motion='reduced']) .harvest-floor { opacity: .34; }
  @media (prefers-reduced-motion: reduce) {
    .smoke, .dust, .build-ring, .robber-impact, .mote, .harvest-beam { display: none; }
    .harvest-floor { opacity: .34; }
  }
</style>
