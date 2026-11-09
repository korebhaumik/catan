<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import type { SpriteName } from '$lib/sprites/art';
  import PixelSprite from '$lib/sprites/PixelSprite.svelte';

  let { icon, primary = false, children, class: className = '', ...rest }: HTMLButtonAttributes & {
    icon?: SpriteName;
    primary?: boolean;
  } = $props();
</script>

<button type="button" class={`btn ${primary ? 'btn-primary' : ''} ${className}`} {...rest}>
  {#if icon}<PixelSprite name={icon} scale={1.25} />{/if}
  {#if children}{@render children()}{/if}
</button>
