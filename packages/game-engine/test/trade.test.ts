import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, emptyResources } from '../src';

describe('trade amount validation at the engine boundary', () => {
  const invalidTrades = [0.5, NaN, Infinity].flatMap((amount) =>
    (['offer', 'request'] as const).map((side) => ({ amount, side })),
  );

  it.each(invalidTrades)('rejects $amount in the $side without changing state', ({ amount, side }) => {
    const state = createGame({
      gameId: 'trade-validation', seed: 'trade-validation',
      players: [
        { id: 'p0', name: 'Ada', color: 'red' },
        { id: 'p1', name: 'Boris', color: 'blue' },
        { id: 'p2', name: 'Cleo', color: 'green' },
      ],
    });
    state.turnNumber = 1;
    state.turn = { playerId: 'p0', hasRolled: true, devCardPlayed: false, freeRoads: 0 };
    state.phase = { kind: 'turn', ...state.turn };
    state.players[0]!.resources.wood = 1;
    state.bank.wood -= 1;
    const before = structuredClone(state);
    const offer = { ...emptyResources(), wood: side === 'offer' ? amount : 1 };
    const request = { ...emptyResources(), ore: side === 'request' ? amount : 1 };

    expect(applyCommand(state, 'p0', { type: 'offerTrade', offer, request })).toMatchObject({
      ok: false, error: { code: 'TRADE_INVALID' },
    });
    expect(state).toEqual(before);
  });
});
