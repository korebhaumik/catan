import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  chooseBotCommand,
  createGame,
  getHexNeighbors,
  stateHash,
  toView,
  type CommandEnvelope,
  type GameCommand,
  type GameState,
  type PlayerId,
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

function playBotGame(seed: string, maxCommands = 8000): { state: GameState; commands: CommandEnvelope[] } {
  let state = createGame({
    seed,
    players: [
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
