import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createBoard, createGame, createReplayGame, createRng, getHexNeighbors, nextFloat,
  stateHash, type BoardState,
} from '../src';
import * as rngModule from '../src/rng';

const legacyTokens = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const options = {
  gameId: 'fallback-replay', seed: 'fallback-game', boardSeed: 'fallback-board',
  players: [
    { id: 'p0', name: 'Ada', color: 'red' as const },
    { id: 'p1', name: 'Boris', color: 'blue' as const },
    { id: 'p2', name: 'Cleo', color: 'green' as const },
  ],
};

afterEach(() => vi.restoreAllMocks());

function redPairs(board: BoardState): string[] {
  const neighbors = getHexNeighbors(board.hexes);
  return Object.values(board.hexes).flatMap((hex) => {
    if (hex.token !== 6 && hex.token !== 8) return [];
    return (neighbors.get(hex.id) ?? []).filter((id) =>
      board.hexes[id]!.token === 6 || board.hexes[id]!.token === 8).map((id) => `${hex.id}/${id}`);
  });
}

function forceExhaustion() {
  const shuffle = rngModule.shuffle;
  return vi.spyOn(rngModule, 'shuffle').mockImplementation((rng, values) => {
    // Consume the real draws, but force the same bad full-token ordering on each retry.
    const result = shuffle(rng, values);
    return values.length === 18 && values.every((value) => typeof value === 'number') ? [...values] : result;
  });
}

describe('Classic fallback compatibility', () => {
  it.each([2, 3, 4])('uses a deterministic safe fallback for %i-player current boards', (seats) => {
    const shuffle = forceExhaustion();
    const rng = createRng('fallback-board');
    const board = createBoard(rng, 'classic', seats, 2);
    expect(shuffle.mock.calls.filter(([, values]) => values.length === 18 && typeof values[0] === 'number')).toHaveLength(500);
    expect(redPairs(board)).toEqual([]);
    expect(Object.values(board.hexes).flatMap((hex) => hex.token === null ? [] : [hex.token]).sort((a, b) => a - b)).toEqual(legacyTokens);
    expect(Object.values(board.hexes).filter((hex) => hex.terrain === 'desert')).toHaveLength(1);
    expect(Object.keys(board.hexes)).toHaveLength(19);
    expect(Object.keys(board.vertices)).toHaveLength(54);
    expect(Object.keys(board.edges)).toHaveLength(72);
    expect(Object.keys(board.ports)).toHaveLength(9);
    expect(new Set(Object.values(board.ports).flatMap((port) => port.vertices)).size).toBe(18);
    for (const port of Object.values(board.ports)) expect(board.edges[port.edgeId]!.hexes).toHaveLength(1);
    const againRng = createRng('fallback-board');
    expect(createBoard(againRng, 'classic', seats, 2)).toEqual(board);
    expect(againRng).toEqual(rng);
    const legacy = createBoard(createRng('fallback-board'), 'classic', seats, 1);
    expect(Object.values(board.hexes).map((hex) => hex.terrain)).toEqual(Object.values(legacy.hexes).map((hex) => hex.terrain));
    expect(board.vertices).toEqual(legacy.vertices);
    expect(board.edges).toEqual(legacy.edges);
  });

  it('preserves the historical fallback token ordering and exact RNG consumption', () => {
    const shuffle = forceExhaustion();
    const rng = createRng('fallback-board');
    const board = createBoard(rng, 'classic', 4, 1);
    expect(shuffle.mock.calls.filter(([, values]) => values.length === 18 && typeof values[0] === 'number')).toHaveLength(500);
    expect(Object.values(board.hexes).filter((hex) => hex.terrain !== 'desert').map((hex) => hex.token)).toEqual(legacyTokens);
    expect(redPairs(board).length).toBeGreaterThan(0);
    // 18 terrain draws + 500 * 17 token draws + 8 port draws.
    const expected = createRng('fallback-board');
    for (let index = 0; index < 18 + 500 * 17 + 8; index++) nextFloat(expected);
    expect(rng).toEqual(expected);
  });

  it.each([1, undefined] as const)('initializes legacy fallback replay boards for version %s', (version) => {
    forceExhaustion();
    const config = { ...createGame({ ...options, config: { rulesVersion: 1 } }).config };
    if (version === undefined) delete config.rulesVersion;
    const initial = createReplayGame({ ...options, config });
    expect(initial.config.rulesVersion).toBe(version);
    expect(initial.board).toEqual(createBoard(createRng(options.boardSeed), 'classic', 3, 1));
    expect(redPairs(initial.board).length).toBeGreaterThan(0);
    expect(stateHash(createReplayGame({ ...options, config }))).toBe(stateHash(initial));
    const current = createGame(options);
    expect(redPairs(current.board)).toEqual([]);
    expect(stateHash(createReplayGame({ ...options, config: current.config }))).toBe(stateHash(current));
    // An explicit board seed keeps the dice/deck RNG independent of board fallback draws.
    expect(current.rng).toEqual(initial.rng);
    expect(current.devDeck).toEqual(initial.devDeck);
  });

  it('does not change ordinary successful-shuffle boards or their RNG states', () => {
    for (let seed = 0; seed < 40; seed++) {
      const legacyRng = createRng(`ordinary-${seed}`);
      const currentRng = createRng(`ordinary-${seed}`);
      expect(createBoard(currentRng, 'classic', 4, 2)).toEqual(createBoard(legacyRng, 'classic', 4, 1));
      expect(currentRng).toEqual(legacyRng);
    }
  });
});
