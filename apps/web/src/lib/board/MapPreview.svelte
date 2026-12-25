<script lang="ts">
  import { BOARD_MAPS, createBoard, createRng, type BoardMapId, type EdgeId, type VertexId } from '@catan/game-engine';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';
  import HarborSprite from '$lib/sprites/HarborSprite.svelte';
  import { getSettings } from '$lib/ui/settings.svelte';
  import { mapPortVertices } from './portVertices';
  import { BOARD_RADIUS } from './viewport';
  import HexTile from './HexTile.svelte';

  // A static, read-only render of the island a seed produces. It calls the same
  // engine board generator the game uses, so a fixed seed previews the real board.
  let { mapId, seed, playerCount, label }: {
    mapId: BoardMapId;
    seed: string;
    playerCount: number;
    label: string;
  } = $props();

  const settings = getSettings();
  const radius = BOARD_RADIUS;
  const half = Math.sqrt(3) * radius / 2;
  const hexShape = `0,${-radius} ${half},${-radius / 2} ${half},${radius / 2} 0,${radius} ${-half},${radius / 2} ${-half},${-radius / 2}`;

  const board = $derived.by(() => {
    try {
      return createBoard(createRng(seed), mapId, playerCount);
    } catch {
      return null;
    }
  });
  const hexes = $derived(board ? Object.values(board.hexes) : []);
  const ports = $derived(board ? Object.values(board.ports) : []);
  const robberHex = $derived(board ? board.hexes[board.robberHex] : undefined);
  const viewBox = $derived.by(() => {
    if (!board) return '-400 -360 800 720';
    const xs = Object.values(board.vertices).map((vertex) => Math.abs(vertex.x));
    const ys = Object.values(board.vertices).map((vertex) => Math.abs(vertex.y));
    const width = 2 * Math.max(...xs) * radius + 150;
    const height = 2 * Math.max(...ys) * radius + 130;
    return `${-width / 2} ${-height / 2} ${width} ${height}`;
  });

  function position(id: VertexId) {
    const vertex = board!.vertices[id];
    return { x: vertex.x * radius, y: vertex.y * radius };
  }

  function portPosition(x: number, y: number, edgeId: EdgeId) {
    const preset = BOARD_MAPS[mapId].rows;
    const land = preset ? board!.hexes[board!.edges[edgeId].hexes[0]] : undefined;
    const dx = x - (land?.x ?? 0);
    const dy = y - (land?.y ?? 0);
    const length = Math.hypot(dx, dy) || 1;
    return { x: x * radius + dx / length * 43, y: y * radius + dy / length * 43 };
  }
</script>

<figure class="map-preview" class:evening={settings.evening}>
  {#if board}
    {#key `${mapId}:${playerCount}:${seed}`}
      <svg class="preview-svg" {viewBox} role="img" aria-label={label}>
        <defs>
          <polygon id="hex-shape" points={hexShape} />
          <clipPath id="terrain-cut"><use href="#hex-shape" /></clipPath>
        </defs>
        <g aria-hidden="true">
          {#each hexes as hex (hex.id)}
            <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 5})`}
              fill="var(--px-bark)" stroke="var(--px-surf)" stroke-width="16" stroke-linejoin="round" />
          {/each}
          {#each hexes as hex (hex.id)}
            <use href="#hex-shape" transform={`translate(${hex.x * radius} ${hex.y * radius + 3})`}
              fill="var(--px-bark)" stroke="var(--px-foam)" stroke-width="7" stroke-linejoin="round" />
          {/each}
          {#each hexes as hex (hex.id)}<HexTile {hex} {radius} />{/each}
          {#each ports as port (port.id)}
            <HarborSprite dock={portPosition(port.x, port.y, port.edgeId)} vertices={mapPortVertices(port, position)}
              ratio={port.ratio} resource={port.resource} patterned={settings.patterns} />
          {/each}
          {#if robberHex}
            <g transform={`translate(${robberHex.x * radius} ${robberHex.y * radius})`}>
              <ellipse cx="0" cy="8" rx="15" ry="5" fill="var(--px-ink)" opacity=".46" />
              <PixelSprite name="robber" scale={2.2} x={-17} y={-25} />
            </g>
          {/if}
        </g>
      </svg>
    {/key}
  {:else}
    <p class="unavailable">This map isn’t available for this table size.</p>
  {/if}
</figure>

<style>
  .map-preview {
    position: relative; display: grid; place-items: center; margin: 0; aspect-ratio: 1 / .92; overflow: hidden;
    background:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='14'%3E%3Cpath fill='%2377aba0' opacity='.22' d='M0 2h8V0h9v2h9v2h-10V2H9v2H0Z'/%3E%3C/svg%3E") 0 0 / 52px 28px,
      var(--px-ocean);
    border: 2px solid var(--px-ink); box-shadow: inset 0 0 0 2px var(--px-deep), inset 0 0 40px #14383f;
  }
  .map-preview.evening {
    --px-foam: #6d8470; --px-surf: #2c5248; box-shadow: inset 0 0 0 2px var(--px-deep);
    background: radial-gradient(ellipse 260% 105% at 50% -12%, var(--evening-sea));
  }
  .preview-svg { width: 100%; height: 100%; animation: preview-in var(--dur-3) var(--step-4) both; }
  @keyframes preview-in { from { opacity: 0; } }
  .unavailable { padding: 20px; color: var(--px-ivory); text-align: center; }
</style>
