import { describe, expect, it } from 'vitest';
import {
  applyCommand, createGame, createReplayGame, emptyResources, nextFloat, nextInt,
  replayCommands, RESOURCES, stateHash, stealRandomResource, toView,
  type GameConfig, type GameState, type ResourceMap,
} from '../src';

const options = {
  gameId: 'steal-compatibility', seed: 'steal-compatibility', boardSeed: 'steal-board',
  players: [
    { id: 'p0', name: 'Ada', color: 'red' as const },
    { id: 'p1', name: 'Boris', color: 'blue' as const },
    { id: 'p2', name: 'Cleo', color: 'green' as const },
  ],
};

function prepare(hand: ResourceMap, rulesVersion: 1 | 2 | undefined = 2): GameState {
  const config: GameConfig = { ...createGame(options).config };
  if (rulesVersion === undefined) delete config.rulesVersion;
  else config.rulesVersion = rulesVersion;
  const state = createReplayGame({ ...options, config });
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'steal', playerId: 'p0', hexId: state.board.robberHex, candidates: ['p1'], reason: 'seven' };
  state.players[1]!.resources = { ...hand };
  for (const resource of RESOURCES) state.bank[resource] -= hand[resource];
  return state;
}

function forceCard(state: GameState, index: number, total: number): number {
  for (let value = 1; value < 100_000; value++) {
    const rng = { value };
    if (nextInt(rng, total) === index) {
      state.rng.value = value;
      return rng.value;
    }
  }
  throw new Error('Cannot select card index');
}

describe('card-weighted theft and replay compatibility', () => {
  it('uses rules version 2 for new games and preserves absent or explicit versions in replays', () => {
    const current = createGame(options);
    expect(current.config.rulesVersion).toBe(2);
    expect(stateHash(createReplayGame({ ...options, config: current.config }))).toBe(stateHash(current));
    const legacyConfig = { ...current.config };
    delete legacyConfig.rulesVersion;
    const legacy = createReplayGame({ ...options, config: legacyConfig });
    expect(legacy.config).not.toHaveProperty('rulesVersion');
    const explicit = createGame({ ...options, config: { ...legacyConfig, rulesVersion: 1 } });
    delete explicit.config.rulesVersion;
    expect(stateHash(legacy)).toBe(stateHash(explicit));
    expect(() => createReplayGame({ ...options, config: { rulesVersion: 3 as 2 } })).toThrow('Unsupported rules version');
  });

  it.each(Array.from({ length: 10 }, (_, index) => index))('resolves card index %i in a nine-wood/one-ore hand', (index) => {
    const state = prepare({ ...emptyResources(), wood: 9, ore: 1 });
    const rngAfter = forceCard(state, index, 10);
    const before = structuredClone(state);
    const command = { type: 'steal', targetPlayerId: 'p1' } as const;
    const result = applyCommand(state, 'p0', command);
    if (!result.ok) throw new Error(result.error.message);
    const resource = index < 9 ? 'wood' : 'ore';
    expect(result.state.players[0]!.resources[resource]).toBe(1);
    expect(result.state.players[1]!.resources[resource]).toBe(before.players[1]!.resources[resource] - 1);
    expect(result.state.rng.value).toBe(rngAfter);
    expect(result.state.bank).toEqual(before.bank);
    expect(state).toEqual(before);
    expect(result.state.phase).toEqual({ kind: 'turn', ...result.state.turn });
    for (const resource of RESOURCES) {
      expect(result.state.bank[resource] + result.state.players.reduce((sum, player) => sum + player.resources[resource], 0)).toBe(19);
    }
    for (const viewer of ['p0', 'p1']) expect(toView(result.state, viewer).log.at(-1)?.data?.resource).toBe(resource);
    expect(toView(result.state, 'p2').log.at(-1)?.data).toBeUndefined();
    expect(toView(result.state, null).log.at(-1)?.data).toBeUndefined();
    const replay = replayCommands(state, [{ commandId: 'steal', playerId: 'p0', command }]);
    expect(replay.error).toBeNull();
    expect(stateHash(replay.state)).toBe(stateHash(result.state));
  });

  it.each([1, undefined] as const)('preserves type-uniform selection and RNG for legacy version %s', (version) => {
    // Avoid a default-argument substitution for the unversioned legacy case.
    const state = prepare({ ...emptyResources(), wood: 9, ore: 1 }, version ?? 1);
    if (version === undefined) delete state.config.rulesVersion;
    for (let value = 1; value < 100_000; value++) {
      const sample = nextFloat({ value });
      if (sample >= .5 && sample < .9) { state.rng.value = value; break; }
    }
    const expected = structuredClone(state);
    const legacyRng = { ...expected.rng };
    expect(nextInt(legacyRng, 2)).toBe(1);
    expected.rng = legacyRng;
    expected.players[0]!.resources.ore++;
    expected.players[1]!.resources.ore--;
    expected.phase = { kind: 'turn', ...expected.turn };
    expected.seq++;
    const result = applyCommand(state, 'p0', { type: 'steal', targetPlayerId: 'p1' });
    if (!result.ok) throw new Error(result.error.message);
    expect(stateHash(result.state)).toBe(stateHash(expected));
    const replay = replayCommands(state, [{ commandId: 'legacy-steal', playerId: 'p0', command: { type: 'steal', targetPlayerId: 'p1' } }]);
    expect(replay.error).toBeNull();
    expect(stateHash(replay.state)).toBe(stateHash(expected));
  });

  it('handles single-resource and empty hands without extra RNG draws', () => {
    const state = prepare({ ...emptyResources(), sheep: 3 });
    const expectedRng = { ...state.rng };
    nextInt(expectedRng, 3);
    expect(stealRandomResource(state, 'p0', 'p1')).toBe('sheep');
    expect(state.rng).toEqual(expectedRng);
    expect(state.players[0]!.resources.sheep).toBe(1);
    expect(state.players[1]!.resources.sheep).toBe(2);
    const empty = prepare(emptyResources());
    const before = structuredClone(empty);
    expect(stealRandomResource(empty, 'p0', 'p1')).toBeNull();
    expect(empty).toEqual(before);
  });
});
