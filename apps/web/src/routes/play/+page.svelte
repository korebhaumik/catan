<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { LocalGameSession, localSetup } from '$lib/game/localSession.svelte';
  import GameTable from '$lib/components/GameTable.svelte';

  let session = $state<LocalGameSession | null>(null);
  let invalidMap = $state(false);

  onMount(() => {
    const name = page.url.searchParams.get('name')?.trim() || 'Player';
    const setup = localSetup(page.url.searchParams);
    if (!setup) {
      invalidMap = true;
      return;
    }
    const local = new LocalGameSession(name, setup);
    session = local;
    return () => local.dispose();
  });
</script>

<svelte:head>
  <title>Catan — local table</title>
</svelte:head>

{#if session}
  <GameTable {session} />
{:else if invalidMap}
  <main class="flex min-h-screen flex-col items-center justify-center gap-4">
    <p role="alert">This map is unavailable for the selected player count.</p>
    <a class="btn" href="/">Back to game setup</a>
  </main>
{:else}
  <div class="flex min-h-screen items-center justify-center text-sm text-[var(--muted)]">
    Setting up the board…
  </div>
{/if}
