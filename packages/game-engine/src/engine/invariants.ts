import type { GameState } from '../model/types';
import { RESOURCES } from '../model/types';
import { RuleError } from '../model/errors';
import { bankSupply } from '../model/resources';
import { countPlayerSettlements, countPlayerCities, countPlayerRoads, PIECE_LIMITS } from '../rules/placement';

export function assertInvariants(state: GameState): void {
  if (state.phase.kind === 'gameOver' && !state.winnerId) {
    throw new RuleError('INVARIANT', 'Game over without a winner');
  }
  if (!state.board.hexes[state.board.robberHex]) {
    throw new RuleError('INVARIANT', 'Robber is not on a valid hex');
  }
  if (!state.players.some((player) => player.id === state.turn.playerId)) {
    throw new RuleError('INVARIANT', 'Turn player is not in the game');
  }
  for (const player of state.players) {
    for (const resource of RESOURCES) {
      if (player.resources[resource] < 0) {
        throw new RuleError('INVARIANT', `${player.name} has negative ${resource}`);
      }
    }
    if (countPlayerRoads(state.board, player.id) > PIECE_LIMITS.roads) {
      throw new RuleError('INVARIANT', `${player.name} has too many roads`);
    }
    if (countPlayerSettlements(state.board, player.id) > PIECE_LIMITS.settlements) {
      throw new RuleError('INVARIANT', `${player.name} has too many settlements`);
    }
    if (countPlayerCities(state.board, player.id) > PIECE_LIMITS.cities) {
      throw new RuleError('INVARIANT', `${player.name} has too many cities`);
    }
  }
  if (state.config.bankScarcity) {
    const supply = bankSupply(state.players.length);
    for (const resource of RESOURCES) {
      const total =
        state.bank[resource] +
        state.players.reduce((sum, player) => sum + player.resources[resource], 0);
      if (total !== supply) {
        throw new RuleError(
          'INVARIANT',
          `Resource conservation failed for ${resource}: expected ${supply}, got ${total}`,
        );
      }
      if (state.bank[resource] < 0) {
        throw new RuleError('INVARIANT', `The bank has negative ${resource}`);
      }
    }
  }
  if (state.phase.kind === 'turn') {
    if (state.phase.playerId !== state.turn.playerId) {
      throw new RuleError('INVARIANT', 'Turn phase and turn state disagree');
    }
    if (
      state.phase.hasRolled !== state.turn.hasRolled ||
      state.phase.devCardPlayed !== state.turn.devCardPlayed ||
      state.phase.freeRoads !== state.turn.freeRoads
    ) {
      throw new RuleError('INVARIANT', 'Turn flags are out of sync');
    }
  }
}

