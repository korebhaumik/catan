<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { LocalGameSession, localSetup } from '$lib/game/localSession.svelte';
  import GameTable from '$lib/components/GameTable.svelte';

  let session = $state<LocalGameSession | null>(null);

  onMount(() => {
    const name = page.url.searchParams.get('name')?.trim() || 'Player';
    const local = new LocalGameSession(name, localSetup(page.url.searchParams));
    session = local;
    return () => local.dispose();
  });
</script>

<svelte:head>
  <title>Catan — local table</title>
</svelte:head>

{#if session}
  <GameTable {session} />
{:else}
  <div class="flex min-h-screen items-center justify-center text-sm text-[var(--muted)]">
    Setting up the board…
  </div>
{/if}
