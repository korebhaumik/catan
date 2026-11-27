import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  chooseBotCommand,
  createBoard,
  createGame,
  createRng,
  getHexNeighbors,
  PORTRAIT_COLORS,
  replayCommands,
  stateHash,
  toView,
  type CommandEnvelope,
  type GameState,
  type PlayerId,
  type PlayerInput,
} from '../src';

function rng(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function actorFor(state: GameState): PlayerId | null {
  if (state.phase.kind === 'gameOver') return null;
  if (state.phase.kind === 'setup') return state.players[state.phase.seatIndex]?.id ?? null;
  if (state.phase.kind === 'discard') return Object.keys(state.phase.pending)[0] ?? null;
  if (state.phase.kind === 'robber' || state.phase.kind === 'steal') return state.phase.playerId;
  return state.phase.playerId;
}

function playBotGame(seed: string, maxCommands = 8000, players?: PlayerInput[]): { state: GameState; commands: CommandEnvelope[] } {
  let state = createGame({
    seed,
    players: players ?? [
      { id: 'p0', name: 'Ada', color: 'red', isBot: true },
      { id: 'p1', name: 'Boris', color: 'blue', isBot: true },
      { id: 'p2', name: 'Cleo', color: 'white', isBot: true },
      { id: 'p3', name: 'Dara', color: 'orange', isBot: true },
    ],
  });
  const random = rng(seed.length + 17);
  const commands: CommandEnvelope[] = [];
  for (let index = 0; index < maxCommands; index += 1) {
    if (state.phase.kind === 'gameOver') return { state, commands };
    const actor = actorFor(state);
    if (!actor) throw new Error('No actor in active phase');
    const command = chooseBotCommand(state, actor, random);
    if (!command) throw new Error(`Bot produced no command in phase ${state.phase.kind}`);
    const result = applyCommand(state, actor, command);
    if (!result.ok) {
      throw new Error(
        `Illegal bot command ${command.type} in ${state.phase.kind}: ${result.error.code} ${result.error.message}`,
      );
    }
    commands.push({ commandId: `c${index}`, playerId: actor, command });
    state = result.state;
  }
  throw new Error('Bot game did not finish');
}

describe('board topology', () => {
  const referenceMaps = [
    ['lagoon', 24],
    ['long-coast', 20],
    ['peninsula', 25],
    ['highlands', 24],
  ] as const;
  const layouts = referenceMaps.flatMap(([mapId, baseTileCount]) =>
    [4, 5, 6].map((seats) => ({ mapId, seats, tileCount: seats > 4 ? 30 : baseTileCount })));

  it.each(layouts)('builds and replays $mapId for $seats players', ({ mapId, seats, tileCount }) => {
    const players = PORTRAIT_COLORS.slice(0, seats).map((color) => ({ id: color, name: color, color }));
    const options = { seed: 'game', boardSeed: 'island', config: { mapId }, players };
    const initial = createGame(options);
    const board = initial.board;
    const hexes = Object.values(board.hexes);
    const neighbors = getHexNeighbors(board.hexes);
    expect(hexes).toHaveLength(tileCount);
    expect(board).toEqual(createBoard(createRng('island'), mapId, seats));
    const arrangement = (hexes: GameState['board']['hexes']) =>
      Object.values(hexes).map(({ terrain, token }) => [terrain, token]);
    expect(arrangement(board.hexes)).not.toEqual(arrangement(createBoard(createRng('next-island'), mapId, seats).hexes));
    expect(board.hexes[board.robberHex]?.terrain).toBe('desert');
    expect(hexes.filter(({ terrain }) => terrain === 'desert')).toHaveLength(seats > 4 || mapId === 'peninsula' ? 2 : 1);
    for (const hex of hexes) {
      if (hex.terrain === 'desert') expect(hex.token).toBeNull();
      else expect(hex.token).toBeTypeOf('number');
      if (hex.token === 6 || hex.token === 8) {
        const adjacent = (neighbors.get(hex.id) ?? []).map((id) => board.hexes[id]?.token);
        expect(adjacent).not.toContain(6);
        expect(adjacent).not.toContain(8);
      }
    }
    const ports = Object.values(board.ports);
    expect(ports).toHaveLength(seats > 4 ? 11 : 9);
    expect(new Set(ports.flatMap(({ vertices }) => vertices)).size).toBe(ports.length * 2);
    for (const port of ports) {
      expect(board.edges[port.edgeId]?.hexes).toHaveLength(1);
      expect(board.edges[port.edgeId]).toMatchObject({ v1: port.vertices[0], v2: port.vertices[1] });
    }
    let state = initial;
    const commands: CommandEnvelope[] = [];
    for (let step = 0; step < seats * 4; step += 1) {
      const playerId = actorFor(state);
      const command = playerId && chooseBotCommand(state, playerId, () => .5);
      if (!playerId || !command) throw new Error('No legal setup action');
      const result = applyCommand(state, playerId, command);
      if (!result.ok) throw new Error(result.error.message);
      state = result.state;
      commands.push({ commandId: String(step), playerId, command });
    }
    expect(state.phase.kind).toBe('turn');
    expect(Object.keys(state.board.buildings)).toHaveLength(seats * 2);
    const replay = replayCommands(createGame({ ...options, config: initial.config }), commands);
    expect(replay.error).toBeNull();
    expect(stateHash(replay.state)).toBe(stateHash(state));
  });

  it('builds the canonical 19/54/72 board with 9 ports', () => {
    const state = createGame({
      seed: 'topology',
      players: [
        { id: 'p0', name: 'A', color: 'red' },
        { id: 'p1', name: 'B', color: 'blue' },
      ],
    });
    expect(Object.keys(state.board.hexes)).toHaveLength(19);
    expect(Object.keys(state.board.vertices)).toHaveLength(54);
    expect(Object.keys(state.board.edges)).toHaveLength(72);
    expect(Object.keys(state.board.ports)).toHaveLength(9);
    expect(Object.values(state.board.edges).filter((edge) => edge.hexes.length === 1)).toHaveLength(30);
    const desert = Object.values(state.board.hexes).find((hex) => hex.terrain === 'desert');
    expect(desert?.id).toBe(state.board.robberHex);
  });

  it('has symmetric vertex and edge adjacency', () => {
    const state = createGame({
      seed: 'adjacency',
      players: [
        { id: 'p0', name: 'A', color: 'red' },
        { id: 'p1', name: 'B', color: 'blue' },
      ],
    });
    for (const edge of Object.values(state.board.edges)) {
      expect(state.board.vertices[edge.v1]?.edges).toContain(edge.id);
      expect(state.board.vertices[edge.v2]?.edges).toContain(edge.id);
    }
    for (const vertex of Object.values(state.board.vertices)) {
      for (const edgeId of vertex.edges) {
        const edge = state.board.edges[edgeId];
        expect(edge?.v1 === vertex.id || edge?.v2 === vertex.id).toBe(true);
      }
    }
  });

  it('never places 6 and 8 on adjacent hexes', () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const state = createGame({
        seed: `numbers-${seed}`,
        players: [
          { id: 'p0', name: 'A', color: 'red' },
          { id: 'p1', name: 'B', color: 'blue' },
        ],
      });
      const neighbors = getHexNeighbors(state.board.hexes);
      for (const hex of Object.values(state.board.hexes)) {
        if (hex.token !== 6 && hex.token !== 8) continue;
        for (const neighborId of neighbors.get(hex.id) ?? []) {
          const neighbor = state.board.hexes[neighborId];
          expect(neighbor?.token === 6 || neighbor?.token === 8).toBe(false);
        }
      }
    }
  });
});

describe('engine simulation', () => {
  it.each([5, 6])('completes and replays a %i-seat game on a 30-hex board', (count) => {
    const seed = `expanded-${count}`;
    const players = PORTRAIT_COLORS.slice(0, count).map((color, index) => ({
      id: `p${index}`, name: color, color, isBot: true,
    }));
    const initial = createGame({ seed, players });
    const hexes = Object.values(initial.board.hexes);
    expect(hexes).toHaveLength(30);
    expect(hexes.filter((hex) => hex.token === null)).toHaveLength(2);
    expect(hexes.filter((hex) => hex.terrain === 'desert')).toHaveLength(2);
    expect(Object.keys(initial.board.ports)).toHaveLength(11);
    expect(Object.values(initial.bank)).toEqual([24, 24, 24, 24, 24]);
    expect(initial.devDeck).toHaveLength(34);
    const neighbors = getHexNeighbors(initial.board.hexes);
    for (const hex of hexes.filter((hex) => hex.token === 6 || hex.token === 8)) {
      expect((neighbors.get(hex.id) ?? []).map((id) => initial.board.hexes[id]?.token)).not.toContain(6);
      expect((neighbors.get(hex.id) ?? []).map((id) => initial.board.hexes[id]?.token)).not.toContain(8);
    }

    const { state, commands } = playBotGame(seed, 12000, players);
    const seats = players.map((player) => player.id);
    const setup = commands.filter(({ command }) => command.type === 'placeSetupSettlement');
    expect(setup.map(({ playerId }) => playerId)).toEqual([...seats, ...[...seats].reverse()]);
    const turns = state.log.filter(({ type }) => type === 'turnStarted').map(({ playerId }) => playerId);
    expect(turns.slice(0, count + 1)).toEqual([...seats, seats[0]]);
    expect(state.log.some(({ type, data }) =>
      type === 'resourcesProduced' && Object.keys(data?.production ?? {}).length > 0)).toBe(true);
    expect(state.winnerId).toBeTruthy();
    const replay = replayCommands(initial, commands);
    expect(replay.error).toBeNull();
    expect(stateHash(replay.state)).toBe(stateHash(state));
  }, 30_000);

  it('plays complete bot games and replays deterministically', () => {
    const first = playBotGame('simulation-1');
    expect(first.state.phase.kind).toBe('gameOver');
    expect(first.state.winnerId).toBeTruthy();

    let replay = createGame({
      seed: 'simulation-1',
      players: [
        { id: 'p0', name: 'Ada', color: 'red', isBot: true },
        { id: 'p1', name: 'Boris', color: 'blue', isBot: true },
        { id: 'p2', name: 'Cleo', color: 'white', isBot: true },
        { id: 'p3', name: 'Dara', color: 'orange', isBot: true },
      ],
    });
    for (const envelope of first.commands) {
      const result = applyCommand(replay, envelope.playerId, envelope.command);
      expect(result.ok).toBe(true);
      if (result.ok) replay = result.state;
    }
    expect(stateHash(replay)).toBe(stateHash(first.state));
    const results = toView(first.state, null).results!;
    expect(results).toEqual(toView(replay, null).results);
    expect(results.dice.reduce((sum, count) => sum + count, 0)).toBe(
      first.state.log.filter((event) => event.type === 'diceRolled').length,
    );
    expect(results.progression.map((point) => point.turn)).toEqual(
      Array.from({ length: first.state.turnNumber + 1 }, (_, turn) => turn),
    );
  });

  it('completes a batch of bot games without stalling', () => {
    for (let seed = 0; seed < 10; seed += 1) {
      const game = playBotGame(`batch-${seed}`, 12000);
      expect(game.state.phase.kind).toBe('gameOver');
      expect(game.state.winnerId).toBeTruthy();
    }
  }, 30_000);

  it('redacts private events from opponents', () => {
    const state = createGame({
      seed: 'redaction',
      players: [
        { id: 'p0', name: 'A', color: 'red' },
        { id: 'p1', name: 'B', color: 'blue' },
      ],
    });
    const target = state.players[0];
    expect(target).toBeTruthy();
    if (!target) return;
    target.resources = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };
    state.bank.sheep -= 1;
    state.bank.wheat -= 1;
    state.bank.ore -= 1;
    state.turnNumber = 1;
    state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
    state.phase = { kind: 'turn', playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
    const result = applyCommand(state, 'p0', { type: 'buyDevCard' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const own = toView(result.state, 'p0');
    const opponent = toView(result.state, 'p1');
    const ownEvent = own.log.find((event) => event.type === 'devCardBought');
    const opponentEvent = opponent.log.find((event) => event.type === 'devCardBought');
    expect(ownEvent?.data?.type).toBeTruthy();
    expect(opponentEvent?.data).toBeUndefined();
    expect(opponent.players[0]?.devCardCount).toBe(1);
    expect(opponent.me?.devCards).toEqual([]);
  });
});

describe('view log limit', () => {
  it('keeps only the newest redacted events', () => {
    let state = createGame({ gameId: 'log-limit', seed: 'log-limit', players: [
      { id: 'a', name: 'A', color: 'red', isBot: true },
      { id: 'b', name: 'B', color: 'blue', isBot: true },
    ] });
    for (let step = 0; step < 60 && state.log.length < 30; step += 1) {
      const actor = state.phase.kind === 'setup' ? state.players[state.phase.seatIndex]!.id : state.turn.playerId;
      const command = chooseBotCommand(state, actor);
      if (!command) break;
      const result = applyCommand(state, actor, command);
      if (!result.ok) break;
      state = result.state;
    }
    expect(state.log.length).toBeGreaterThan(10);
    const full = toView(state, 'a');
    const tail = toView(state, 'a', { logLimit: 10 });
    expect(tail.log).toEqual(full.log.slice(-10));
    expect({ ...tail, log: full.log }).toEqual(full);
  });
});
