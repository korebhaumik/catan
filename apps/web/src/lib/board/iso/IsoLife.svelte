<script lang="ts">
  import { getSettings } from '$lib/ui/settings.svelte';
  import type { IsoArt } from './art';
  import { picture } from './sharp.svelte';

  // Passing ships, gulls and clouds. They are plain elements moved by the compositor, so they glide
  // smoothly without making the board repaint. `sea` travels behind the island and `sky` above it.
  let { layer, viewBox, width, reach }: {
    layer: 'sea' | 'sky';
    viewBox: string;
    /** Layout width of the map, which the view box fills exactly. */
    width: number;
    /** Size of the framed scene in board units. */
    reach: { width: number; height: number };
  } = $props();

  const settings = getSettings();
  const time = $derived(settings.evening ? 'evening' : 'day');
  const view = $derived(viewBox.split(' ').map(Number));
  const scale = $derived(width / (view[2] || 1));
  const x = $derived(reach.width / 2), y = $derived(reach.height / 2);

  // Ships follow the slant of the coast, well clear of the docks.
  const ships = $derived([
    { name: 'ship-right', from: [-x - 330, -20], to: [30, y + 190], seconds: 120, wait: -18 },
    { name: 'ship-left', from: [x + 380, 10], to: [40, y + 205], seconds: 150, wait: -84 },
    { name: 'ship-right', from: [20, -y - 200], to: [x + 420, 32], seconds: 140, wait: -52 },
  ]);
  const clouds = $derived([
    { name: 'cloud-0', y: -y - 2, seconds: 190, wait: -62, size: 1 },
    { name: 'cloud-2', y: y + 34, seconds: 230, wait: -160, size: 1.15 },
    { name: 'cloud-1', y: -y + 34, seconds: 150, wait: -128, size: .9 },
    { name: 'cloud-1', y: y - 14, seconds: 170, wait: -40, size: 1.1 },
  ]);
  const gulls = $derived([
    { rx: x * .82, ry: y * .74, seconds: 46, wait: 0 }, { rx: x * .82, ry: y * .74, seconds: 46, wait: -1.1 },
    { rx: x * .79, ry: y * .70, seconds: 46, wait: -2.0 }, { rx: x * .55, ry: y * .95, seconds: 58, wait: -30 },
    { rx: x * .53, ry: y * .92, seconds: 58, wait: -31.2 },
  ]);
  const box = (art: IsoArt) => `left:${art.left}px;top:${art.top}px;width:${art.width}px;height:${art.height}px`;
</script>

<div class="life" class:evening={settings.evening} aria-hidden="true">
  <div class="world" style={`transform:scale(${scale}) translate(${-(view[0] ?? 0)}px,${-(view[1] ?? 0)}px)`}>
    {#if layer === 'sea'}
      {#each ships as ship, i (i)}
        {@const art = picture(ship.name, time)}
        {#if art}
          <div class="sailing" style={`--x0:${ship.from[0]}px;--y0:${ship.from[1]}px;--x1:${ship.to[0]}px;--y1:${ship.to[1]}px;animation-duration:${ship.seconds}s;animation-delay:${ship.wait}s`}>
            <svg class="wake" class:turned={ship.name === 'ship-left'} width="64" height="40" viewBox="0 0 64 40" shape-rendering="crispEdges">
              <path d="M44 22h6v2h-6zM34 17h8v2h-8zM38 26h6v2h-6zM22 11h9v1h-9zM26 21h7v1h-7zM8 5h10v1H8zM14 15h7v1h-7zM0 0h6v1H0zM2 10h6v1H2z" />
            </svg>
            <img src={art.href} alt="" draggable="false" style={box(art)} />
          </div>
        {/if}
      {/each}
    {:else}
      {#each clouds as cloud, i (i)}
        {@const art = picture(cloud.name, time)}
        {#if art}
          <div class="cloud" style={`--from:${-x - 420}px;--to:${x + 420}px;--y:${cloud.y}px;--size:${cloud.size};animation-duration:${cloud.seconds}s;animation-delay:${cloud.wait}s`}>
            <img src={art.href} alt="" draggable="false" style={box(art)} />
          </div>
        {/if}
      {/each}
      {#each gulls as gull, i (i)}
        <div class="gull-x" style={`--r:${gull.rx}px;animation-duration:${gull.seconds}s;animation-delay:${gull.wait}s`}>
          <div class="gull-y" style={`--r:${gull.ry}px;animation-duration:${gull.seconds}s;animation-delay:${gull.wait - gull.seconds / 4}s`}>
            <svg class="gull-shade" width="9" height="4" viewBox="0 0 9 4"><path d="M0 1h3v1h3V1h3v1H6v1H3V2H0Z" /></svg>
            <svg class="gull" width="11" height="12" viewBox="0 0 11 12" shape-rendering="crispEdges"><path d="M0 0h2v1h1v1h1v1h3V2h1V1h1V0h2v1H9v1H8v2H7v1H4V4H3V2H2V1H0Z" /></svg>
            <svg class="gull low" width="11" height="12" viewBox="0 0 11 12" shape-rendering="crispEdges"><path d="M0 5h2V4h2V3h3v1h2v1h2v1H8V5H7v1H4V5H3v1H0Z" /></svg>
          </div>
        </div>
      {/each}
    {/if}
  </div>
</div>

<style>
  .life { position: absolute; inset: 0; overflow: hidden; pointer-events: none; animation: appear 900ms 1200ms backwards; }
  @keyframes appear { from { opacity: 0; } }
  .world { position: absolute; top: 0; left: 0; width: 0; height: 0; transform-origin: 0 0; }
  .world img { position: absolute; max-width: none; }
  .sailing, .cloud, .gull-x, .gull-y { position: absolute; top: 0; left: 0; width: 0; height: 0; }
  .sailing { animation: sail linear infinite; }
  @keyframes sail {
    from { transform: translate(var(--x0), var(--y0)); opacity: 0; }
    6%, 94% { opacity: 1; }
    to { transform: translate(var(--x1), var(--y1)); opacity: 0; }
  }
  .wake { position: absolute; right: 4px; bottom: -6px; fill: #cfeee2; opacity: .62; }
  .wake.turned { right: auto; left: 4px; transform: scaleX(-1); }
  .evening .wake { fill: #e0b3ae; opacity: .5; }
  .cloud { animation: float linear infinite; }
  .cloud img { opacity: .86; }
  .evening .cloud img { opacity: .8; }
  @keyframes float { from { transform: translate(var(--from), var(--y)) scale(var(--size)); } to { transform: translate(var(--to), var(--y)) scale(var(--size)); } }
  /* Two swings a quarter turn apart trace an ellipse. */
  .gull-x { animation: swing-x ease-in-out infinite alternate; }
  .gull-y { animation: swing-y ease-in-out infinite alternate; }
  @keyframes swing-x { from { transform: translateX(calc(-1 * var(--r))); } to { transform: translateX(var(--r)); } }
  @keyframes swing-y { from { transform: translateY(calc(-1 * var(--r))); } to { transform: translateY(var(--r)); } }
  .gull { position: absolute; left: -5px; top: -46px; fill: #fbf7e8; animation: flap .72s steps(1, end) infinite; }
  .low { animation-delay: -.36s; }
  .evening .gull { fill: #f3c9b8; }
  .gull-shade { position: absolute; left: 8px; top: 0; fill: #0c1c24; opacity: .28; }
  /* Two wing poses take turns. Opacity keeps the flapping off the main thread. */
  @keyframes flap { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
</style>
