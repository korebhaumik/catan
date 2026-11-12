import { describe, expect, it } from 'vitest';
import {
  applyCommand,
  chooseBotCommand,
  createGame,
  getLegalCommands,
  getLegalHints,
  PORTRAIT_COLORS,
  type GameCommand,
  type GameState,
} from '../src';

describe('legal command execution audit', () => {
  it.each([3, 4, 5, 6])('executes every advertised command across a seeded %i-player phase trace', (seats) => {
    let state: GameState = createGame({
      gameId: `legal-audit-${seats}`, seed: `legal-audit-${seats}`,
      config: { allowTradeBeforeRoll: seats % 2 === 0 },
      players: PORTRAIT_COLORS.slice(0, seats).map((color, index) => ({ id: `p${index}`, name: color, color, isBot: true })),
    });
    let audited = 0;
    for (let step = 0; step < 180 && state.phase.kind !== 'gameOver'; step++) {
      for (const player of state.players) {
        const commands = getLegalCommands(state, player.id);
        const hints = getLegalHints(state, player.id);
        for (const command of commands) {
          const result = applyCommand(state, player.id, command);
          if (!result.ok) throw new Error(`${player.id}/${state.phase.kind}/${JSON.stringify(command)}: ${result.error.code}`);
          audited++;
          if (result.state.phase.kind === 'turn') expect(result.state.phase).toEqual({ kind: 'turn', ...result.state.turn });
        }
        for (const [kind, locations] of Object.entries(hints.build)) {
          for (const id of locations) {
            const command: GameCommand = kind === 'roads' ? { type: 'buildRoad', edgeId: id }
              : kind === 'cities' ? { type: 'buildCity', vertexId: id } : { type: 'buildSettlement', vertexId: id };
            expect(commands).toContainEqual(command);
          }
        }
      }
      const phase = state.phase;
      const actorId = phase.kind === 'setup' ? state.players[phase.seatIndex]!.id
        : phase.kind === 'discard' ? Object.keys(phase.pending)[0]! : phase.playerId;
      const command = chooseBotCommand(state, actorId);
      if (!command) throw new Error('No trace command');
      const result = applyCommand(state, actorId, command);
      if (!result.ok) throw new Error(result.error.message);
      state = result.state;
    }
    expect(audited).toBeGreaterThan(500);
  });
});
