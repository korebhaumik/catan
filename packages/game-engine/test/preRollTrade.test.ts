import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, getLegalCommands, getLegalHints, type GameState } from '../src';

function makeGame(allowTradeBeforeRoll: boolean): GameState {
  const state = createGame({
    gameId: 'pre-roll-trade', seed: 'pre-roll-trade', config: { allowTradeBeforeRoll },
    players: [
      { id: 'p0', name: 'Ada', color: 'red' },
      { id: 'p1', name: 'Boris', color: 'blue' },
      { id: 'p2', name: 'Cleo', color: 'green' },
    ],
  });
  state.turnNumber = 1;
  state.turn = { playerId: 'p0', hasRolled: false, devCardPlayed: false, freeRoads: 0 };
  state.phase = { kind: 'turn', ...state.turn };
  state.players[0]!.resources.wood = 4;
  state.bank.wood -= 4;
  return state;
}

describe('pre-roll maritime trade legality', () => {
  it.each([2, 3, 4] as const)('advertises an executable %i:1 exchange when the option is enabled', (ratio) => {
    const state = makeGame(true);
    if (ratio !== 4) {
      const port = Object.values(state.board.ports).find((candidate) =>
        candidate.ratio === ratio && (ratio === 3 || candidate.resource === 'wood'))!;
      state.board.buildings[port.vertices[0]] = { playerId: 'p0', kind: 'settlement' };
    }
    const command = { type: 'maritimeTrade', give: 'wood', receive: 'ore' } as const;
    const result = applyCommand(state, 'p0', command);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.players[0]!.resources).toMatchObject({ wood: 4 - ratio, ore: 1 });
    expect(result.state.phase).toEqual({ kind: 'turn', ...result.state.turn });
    expect(result.state.turn.hasRolled).toBe(false);
    expect(getLegalCommands(state, 'p0')).toContainEqual(command);
    expect(getLegalHints(state, 'p0').commands).toContainEqual(command);
    expect(getLegalCommands(state, 'p1')).not.toContainEqual(command);
  });

  it('keeps pre-roll exchanges unavailable when the option is disabled', () => {
    const state = makeGame(false);
    const command = { type: 'maritimeTrade', give: 'wood', receive: 'ore' } as const;
    expect(getLegalCommands(state, 'p0')).not.toContainEqual(command);
    expect(applyCommand(state, 'p0', command)).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
  });

  it('does not advertise empty-bank, unaffordable, or same-resource exchanges', () => {
    const state = makeGame(true);
    state.players[1]!.resources.ore = state.bank.ore;
    state.bank.ore = 0;
    const trades = getLegalCommands(state, 'p0').filter((command) => command.type === 'maritimeTrade');
    expect(trades).toContainEqual({ type: 'maritimeTrade', give: 'wood', receive: 'brick' });
    expect(trades.every((command) => command.give === 'wood' && command.receive !== 'wood' && command.receive !== 'ore')).toBe(true);
  });
});
