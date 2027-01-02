<script lang="ts" module>
  // Crisp 16×16 glyphs for square icon buttons, drawn on whole pixels.
  const PATHS = {
    pause: 'M4 3h3v10H4zM9 3h3v10H9z',
    play: 'M5 3h2v10H5zM7 4h1v8H7zM8 5h1v6H8zM9 6h1v4H9zM10 7h1v2h-1z',
    home: 'M7 2h2v1H7zM6 3h4v1H6zM5 4h6v1H5zM11 3h1v2h-1zM4 5h8v1H4zM3 6h10v1H3zM2 7h12v1H2zM3 8h10v6H3zM7 10h2v4H7z',
    gear: 'M7 2h2v2H7zM7 12h2v2H7zM2 7h2v2H2zM12 7h2v2h-2zM3 3h2v2H3zM11 3h2v2h-2zM3 11h2v2H3zM11 11h2v2h-2zM5 4h6v1h1v6h-1v1H5v-1H4V5h1zM7 6h2v1h1v2H9v1H7V9H6V7h1z',
    leave: 'M2 2h7v2H4v8h5v2H2zM6 7h4v2H6zM10 5h1v6h-1zM11 6h1v4h-1zM12 7h1v2h-1z',
    eye: 'M5 4h6v1H5zM3 5h2v1H3zM11 5h2v1h-2zM2 6h1v4H2zM13 6h1v4h-1zM3 10h2v1H3zM11 10h2v1h-2zM5 11h6v1H5zM6 6h4v4H6z',
    eyeOff: 'M5 4h5v1H5zM3 5h2v1H3zM2 6h1v4H2zM13 6h1v4h-1zM3 10h2v1H3zM11 10h2v1h-2zM6 11h5v1H6zM12 2h2v2h-2zM10 4h2v2h-2zM8 6h2v2H8zM6 8h2v2H6zM4 10h2v2H4zM2 12h2v2H2z',
    pencil: 'M11 2h2v1h1v2h-1v1h-1V5h-1V4h-1V3h1zM9 4h1v1h1v1h1v1h-1v1h-1v1H9v1H8v1H7v1H6v1H3v-3h1V9h1V8h1V7h1V6h1V5h1z',
    check: 'M2 7h1v3h-1zM3 8h1v3h-1zM4 9h1v3h-1zM5 10h1v3h-1zM6 10h1v3h-1zM7 9h1v3h-1zM8 8h1v3h-1zM9 7h1v3h-1zM10 6h1v3h-1zM11 5h1v3h-1zM12 4h1v3h-1zM13 3h1v3h-1z',
    cross: 'M3 3h2v1h-2zM11 3h2v1h-2zM3 4h3v1h-3zM10 4h3v1h-3zM4 5h3v1h-3zM9 5h3v1h-3zM5 6h6v1h-6zM6 7h4v1h-4zM6 8h4v1h-4zM5 9h6v1h-6zM4 10h3v1h-3zM9 10h3v1h-3zM3 11h3v1h-3zM10 11h3v1h-3zM3 12h2v1h-2zM11 12h2v1h-2z',
    bot: 'M7 1h2v2h4v1h1v8h-1v1H3v-1H2V4h1V3h4zM5 6v2h2V6zM9 6v2h2V6zM5 10v1h6v-1z',
    die: 'M3 2h10v1h1v10h-1v1H3v-1H2V3h1zM4 4v2h2V4zM10 4v2h2V4zM7 7v2h2V7zM4 10v2h2v-2zM10 10v2h2v-2z',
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
