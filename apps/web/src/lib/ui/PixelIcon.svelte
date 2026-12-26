<script lang="ts" module>
  // Crisp 16×16 glyphs for square icon buttons, drawn on whole pixels.
  const PATHS = {
    pause: 'M4 3h3v10H4zM9 3h3v10H9z',
    play: 'M5 3h2v10H5zM7 4h1v8H7zM8 5h1v6H8zM9 6h1v4H9zM10 7h1v2h-1z',
    home: 'M7 2h2v1H7zM6 3h4v1H6zM5 4h6v1H5zM11 3h1v2h-1zM4 5h8v1H4zM3 6h10v1H3zM2 7h12v1H2zM3 8h10v6H3zM7 10h2v4H7z',
    gear: 'M7 2h2v2H7zM7 12h2v2H7zM2 7h2v2H2zM12 7h2v2h-2zM3 3h2v2H3zM11 3h2v2h-2zM3 11h2v2H3zM11 11h2v2h-2zM5 4h6v1h1v6h-1v1H5v-1H4V5h1zM7 6h2v1h1v2H9v1H7V9H6V7h1z',
    leave: 'M2 2h7v2H4v8h5v2H2zM6 7h4v2H6zM10 5h1v6h-1zM11 6h1v4h-1zM12 7h1v2h-1z',
    eye: 'M5 4h6v1H5zM3 5h2v1H3zM11 5h2v1h-2zM2 6h1v4H2zM13 6h1v4h-1zM3 10h2v1H3zM11 10h2v1h-2zM5 11h6v1H5zM6 6h4v4H6z',
    eyeOff: 'M5 4h5v1H5zM3 5h2v1H3zM2 6h1v4H2zM13 6h1v4h-1zM3 10h2v1H3zM11 10h2v1h-2zM6 11h5v1H6zM12 2h2v2h-2zM10 4h2v2h-2zM8 6h2v2H8zM6 8h2v2H6zM4 10h2v2H4zM2 12h2v2H2z'
  } as const;
  export type PixelIconName = keyof typeof PATHS;
</script>

<script lang="ts">
  let { name, size = 20 }: { name: PixelIconName; size?: number } = $props();
</script>

<svg class="pixel-icon" viewBox="0 0 16 16" width={size} height={size} shape-rendering="crispEdges" aria-hidden="true" focusable="false">
  <path fill="currentColor" fill-rule="evenodd" d={PATHS[name]} />
</svg>

<style>
  .pixel-icon { display: block; flex: none; }
</style>
