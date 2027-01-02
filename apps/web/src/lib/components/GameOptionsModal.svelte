<script lang="ts">
  import { untrack } from 'svelte';
  import { BOARD_MAP_IDS, BOARD_MAPS, defaultBoardMap, MAX_VICTORY_POINTS, MIN_VICTORY_POINTS, supportsBoardMap, TRADE_BONUS_SECONDS, type TableSize } from '@catan/game-engine';
  import { MAX_BOARD_SEED_LENGTH, MAX_TURN_SECONDS } from '@catan/protocol';
  import type { VoyageOptions } from '$lib/game/voyageOptions';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';
  import MapPreview from '$lib/board/MapPreview.svelte';

  let { options, playerCount, bots, readOnly = false, onSave, onClose }: {
    options: VoyageOptions;
    playerCount: TableSize;
    bots: { id: string; name: string }[];
    /** Shows the current options without letting the viewer change them. */
    readOnly?: boolean;
    onSave: (options: VoyageOptions, bots: { playerId: string; name: string }[]) => void;
    onClose: () => void;
  } = $props();

  const id = $props.id();
  const randomSeed = () => `isle-${Math.random().toString(36).slice(2, 8)}`;
  // Live preview state. The form still saves through FormData, as before.
  let mapChoice = $state(untrack(() => options.mapId ?? defaultBoardMap(playerCount)));
  let seedText = $state(untrack(() => options.seed));
  let sample = $state(randomSeed());
  // A viewer has no edits to keep, so follow the host's saved options.
  $effect(() => {
    if (!readOnly) return;
    mapChoice = options.mapId ?? defaultBoardMap(playerCount);
    seedText = options.seed;
  });
  const previewSeed = $derived(seedText.trim() || sample);
  const fixedSeed = $derived(seedText.trim().length > 0);

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (readOnly || !(event.currentTarget instanceof HTMLFormElement)) return;
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? '').trim();
    onSave({
      mapId: BOARD_MAP_IDS.find((mapId) => mapId === value('map')),
      seed: value('seed'),
      turnSeconds: Number(value('turnSeconds')),
      rollSeconds: Number(value('rollSeconds')),
      robberSeconds: Number(value('robberSeconds')),
      rules: {
        victoryPoints: Number(value('victoryPoints')),
        hideBankCounts: fields.has('hideBankCounts'),
        friendlyRobber: fields.has('friendlyRobber'),
        allowDomesticTrade: fields.has('allowDomesticTrade'),
      },
    }, bots.map(({ id, name }) => ({ playerId: id, name: value(`bot-${id}`) || name })));
  }
</script>

<PixelModal title="Board & bot options" eyebrow="Game settings" icon="compass" wide class="options-modal" {onClose}>
  {#if readOnly}<p class="read-only-note">Only the host can change these options.</p>{/if}
  <form onsubmit={save}>
    <fieldset disabled={readOnly}>
      <legend class="pixel-label">Game rules</legend>
      <div class="fields">
        <label class="field">
          <span>Victory points to win</span>
          <input type="number" name="victoryPoints" min={MIN_VICTORY_POINTS} max={MAX_VICTORY_POINTS}
            step="1" required value={options.rules.victoryPoints} />
        </label>
        <label class="field">
          <span>Turn limit (seconds)</span>
          <input type="number" name="turnSeconds" min="0" max={MAX_TURN_SECONDS} step="1"
            required value={options.turnSeconds} aria-describedby={`${id}-timer`} />
        </label>
        <label class="field">
          <span>Dice roll limit (seconds)</span>
          <input type="number" name="rollSeconds" min="1" max={MAX_TURN_SECONDS} step="1"
            required value={options.rollSeconds} aria-describedby={`${id}-timer`} />
        </label>
        <label class="field">
          <span>Robber limit (seconds)</span>
          <input type="number" name="robberSeconds" min="1" max={MAX_TURN_SECONDS} step="1"
            required value={options.robberSeconds} aria-describedby={`${id}-timer`} />
        </label>
      </div>
      <p class="muted" id={`${id}-timer`}>Set the turn limit to 0 to switch off all three timers. The turn limit starts after the roll, and each trade adds {TRADE_BONUS_SECONDS} seconds. Discards after a 7 use the robber limit. When time runs out, the game rolls, discards, moves the robber or ends the turn for you. Setup is untimed.</p>
      <div class="toggles">
        <label><input type="checkbox" name="hideBankCounts" checked={options.rules.hideBankCounts} /> Hide bank card counts</label>
        <label><input type="checkbox" name="friendlyRobber" checked={options.rules.friendlyRobber} /> Protect players with 2 or fewer points from theft</label>
        <label><input type="checkbox" name="allowDomesticTrade" checked={options.rules.allowDomesticTrade} /> Allow trades between players</label>
      </div>
    </fieldset>

    <fieldset disabled={readOnly}>
      <legend class="pixel-label">Island</legend>
      <label class="field">
        <span>Board map</span>
        <select name="map" bind:value={mapChoice}>
          {#each BOARD_MAP_IDS as mapId (mapId)}
            {@const map = BOARD_MAPS[mapId]}
            <option value={mapId} disabled={!supportsBoardMap(mapId, playerCount)}>
              {map.name} · {map.seats[0]}–{map.seats.at(-1)} players
            </option>
          {/each}
        </select>
      </label>
      <label class="field">
        <span>World seed (optional)</span>
        <input name="seed" bind:value={seedText} maxlength={MAX_BOARD_SEED_LENGTH} placeholder="Random each voyage" />
      </label>
      <p class="muted">Reuse the same map, board size, and seed to get the same tiles, numbers, and ports.</p>
    </fieldset>

    <aside class="preview" aria-labelledby={`${id}-preview`}>
      <h3 class="eyebrow" id={`${id}-preview`}>Island preview</h3>
      <MapPreview mapId={mapChoice} seed={previewSeed} {playerCount}
        label={`${BOARD_MAPS[mapChoice].name} map preview for ${playerCount} players${fixedSeed ? `, seed ${seedText.trim()}` : ''}`} />
      <div class="preview-meta">
        <span class="chip">{BOARD_MAPS[mapChoice].name} · {playerCount} settlers</span>
        <span class="chip" class:chip-accent={fixedSeed}>{fixedSeed ? `Seed ${seedText.trim()}` : 'Sample island'}</span>
      </div>
      <p class="muted preview-note" aria-live="polite">{fixedSeed
        ? 'Your game will use exactly this island.'
        : readOnly ? 'Each voyage is random. This is only an example.'
        : 'Each voyage is random. Keep this island to play on it.'}</p>
      {#if !readOnly}<div class="preview-actions">
        <PixelButton class="btn-sm" icon="compass" onclick={() => { seedText = ''; sample = randomSeed(); }}>{fixedSeed ? 'Random island' : 'Shuffle'}</PixelButton>
        {#if !fixedSeed}<PixelButton class="btn-sm" icon="ship" onclick={() => seedText = sample}>Keep this island</PixelButton>{/if}
      </div>{/if}
    </aside>

    <fieldset disabled={readOnly}>
      <legend class="pixel-label">Crew</legend>
      {#if bots.length}
        <div class="fields">
          {#each bots as bot, i (bot.id)}
            <label class="field"><span>Bot {i + 1} name</span><input name={`bot-${bot.id}`} maxlength="18" value={bot.name} /></label>
          {/each}
        </div>
      {:else}
        <p class="muted">{readOnly ? 'No bots have joined yet.' : 'Add bots in the lobby to name them here.'}</p>
      {/if}
    </fieldset>

    <div class="actions">
      {#if readOnly}
        <PixelButton onclick={onClose}>Close</PixelButton>
      {:else}
        <PixelButton class="btn-ghost" onclick={onClose}>Cancel</PixelButton>
        <PixelButton type="submit" primary>Save options</PixelButton>
      {/if}
    </div>
  </form>
</PixelModal>

<style>
  form, .field, .toggles { display: grid; gap: 6px; }
  form { gap: 16px; }
  :global(.pixel-modal.wide.options-modal) { width: min(calc(100% - 32px), 980px); }
  @media (min-width: 860px) {
    form { grid-template-columns: minmax(0, 1fr) minmax(300px, 380px); column-gap: 24px; align-items: start; }
    fieldset { grid-column: 1; }
    .preview { grid-column: 2; grid-row: 1 / span 3; position: sticky; top: 0; }
    .actions { grid-column: 1 / -1; }
  }
  .preview { display: grid; gap: 10px; min-width: 0; }
  .preview-meta, .preview-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .preview-actions :global(.btn) { flex: 1; }
  .preview-note { margin: 0; }
  fieldset { min-width: 0; display: grid; gap: 10px; }
  fieldset .muted { margin: -2px 0 2px; }
  legend { margin-bottom: 10px; color: var(--px-gold); }
  fieldset:not(:first-child) { padding-top: 16px; border-top: 2px solid var(--line-soft); }
  .field > span { color: var(--muted); font-size: var(--small); font-weight: 650; }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 10px; }
  .field input { width: 100%; }
  .muted { margin: 6px 0 10px; font-size: var(--small); }
  .toggles { gap: 2px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .toggles label { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 6px 10px; background: var(--panel-2); cursor: pointer; }
  .toggles label:hover { background: var(--panel-3); }
  .toggles input { flex: none; }
  .read-only-note { margin-bottom: 16px; padding: 8px 10px; color: var(--muted); font-size: var(--small); background: var(--surface-sunk); border-left: 3px solid var(--line); }
  /* Keep read-only values legible while dropping the cues that invite editing. */
  fieldset:disabled :is(input, select) { opacity: 1; cursor: default; }
  fieldset:disabled :is(input:not([type='checkbox']), select) { color: var(--text); -webkit-text-fill-color: currentColor; background-color: transparent; background-image: none; box-shadow: 0 0 0 1px var(--line-soft); }
  fieldset:disabled .toggles label { cursor: default; background: var(--panel-2); }
  .actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; border-top: 2px solid var(--line-soft); padding-top: 14px; }
  .actions :global(.btn) { min-width: 120px; }
</style>
