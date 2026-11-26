<script lang="ts">
  import { BOARD_MAP_IDS, BOARD_MAPS, defaultBoardMap, MAX_VICTORY_POINTS, MIN_VICTORY_POINTS, supportsBoardMap, type TableSize } from '@catan/game-engine';
  import { MAX_BOARD_SEED_LENGTH, MAX_TURN_SECONDS } from '@catan/protocol';
  import type { VoyageOptions } from '$lib/game/voyageOptions';
  import PixelButton from '$lib/ui/PixelButton.svelte';
  import PixelModal from '$lib/ui/PixelModal.svelte';

  let { options, playerCount, bots, onSave, onClose }: {
    options: VoyageOptions;
    playerCount: TableSize;
    bots: { id: string; name: string }[];
    onSave: (options: VoyageOptions, bots: { playerId: string; name: string }[]) => void;
    onClose: () => void;
  } = $props();

  const id = $props.id();

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!(event.currentTarget instanceof HTMLFormElement)) return;
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? '').trim();
    onSave({
      mapId: BOARD_MAP_IDS.find((mapId) => mapId === value('map')),
      seed: value('seed'),
      turnSeconds: Number(value('turnSeconds')),
      rules: {
        victoryPoints: Number(value('victoryPoints')),
        hideBankCounts: fields.has('hideBankCounts'),
        friendlyRobber: fields.has('friendlyRobber'),
        allowDomesticTrade: fields.has('allowDomesticTrade'),
      },
    }, bots.map(({ id, name }) => ({ playerId: id, name: value(`bot-${id}`) || name })));
  }
</script>

<PixelModal title="Board & bot options" eyebrow="Game settings" icon="compass" wide {onClose}>
  <form onsubmit={save}>
    <fieldset>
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
      </div>
      <p class="muted" id={`${id}-timer`}>Use 0 for no limit. Setup is untimed. On expiry, the game finishes any required moves and passes the turn.</p>
      <div class="toggles">
        <label><input type="checkbox" name="hideBankCounts" checked={options.rules.hideBankCounts} /> Hide bank card counts</label>
        <label><input type="checkbox" name="friendlyRobber" checked={options.rules.friendlyRobber} /> Protect players with 2 or fewer points from theft</label>
        <label><input type="checkbox" name="allowDomesticTrade" checked={options.rules.allowDomesticTrade} /> Allow trades between players</label>
      </div>
    </fieldset>

    <fieldset>
      <legend class="pixel-label">Island &amp; crew</legend>
      <label class="field">
        <span>Board map</span>
        <select name="map" value={options.mapId ?? defaultBoardMap(playerCount)}>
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
        <input name="seed" value={options.seed} maxlength={MAX_BOARD_SEED_LENGTH} placeholder="Random each voyage" />
      </label>
      <p class="muted">Reuse the same map, board size, and seed to get the same tiles, numbers, and ports.</p>
      {#if bots.length}
        <div class="fields">
          {#each bots as bot, i (bot.id)}
            <label class="field"><span>Bot {i + 1} name</span><input name={`bot-${bot.id}`} maxlength="18" value={bot.name} /></label>
          {/each}
        </div>
      {:else}
        <p class="muted">Add bots in the lobby to name them here.</p>
      {/if}
    </fieldset>

    <div class="actions">
      <PixelButton class="btn-ghost" onclick={onClose}>Cancel</PixelButton>
      <PixelButton type="submit" primary>Save options</PixelButton>
    </div>
  </form>
</PixelModal>

<style>
  form, .field, .toggles { display: grid; gap: 6px; }
  form { gap: 16px; }
  fieldset { min-width: 0; display: grid; gap: 10px; }
  fieldset .muted { margin: -2px 0 2px; }
  legend { margin-bottom: 10px; color: var(--px-gold); }
  fieldset + fieldset { padding-top: 16px; border-top: 2px solid var(--line-soft); }
  .field > span { color: var(--muted); font-size: var(--small); font-weight: 650; }
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 10px; }
  .field input { width: 100%; }
  .muted { margin: 6px 0 10px; font-size: var(--small); }
  .toggles { gap: 2px; background: var(--px-ink); border: 2px solid var(--px-ink); }
  .toggles label { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 6px 10px; background: var(--panel-2); cursor: pointer; }
  .toggles label:hover { background: var(--panel-3); }
  .toggles input { flex: none; }
  .actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; border-top: 2px solid var(--line-soft); padding-top: 14px; }
  .actions :global(.btn) { min-width: 120px; }
</style>
