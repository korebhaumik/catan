<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children, parchment = false, class: className = '' }: {
    children: Snippet;
    parchment?: boolean;
    class?: string;
  } = $props();
</script>

<section class={`panel frame-corners ${parchment ? 'parchment' : ''} ${className}`}>
  {@render children()}
</section>
