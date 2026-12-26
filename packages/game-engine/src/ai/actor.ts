import type { GameState, PlayerId } from '../model/types';
import { isTradeResponder } from '../rules/trade';

// Select an actor without scheduling it or consuming the game RNG. Both local
// and online sessions own their timers and call the same bot policy afterwards.
export function nextBotActor(
  state: Pick<GameState, 'phase' | 'players' | 'trades' | 'turn'>,
): PlayerId | null {
  const { phase, players, trades } = state;
  switch (phase.kind) {
    case 'gameOver':
      return null;
    case 'setup': {
      const player = players[phase.seatIndex];
      return player?.isBot ? player.id : null;
    }
    case 'discard':
      return players.find((player) => player.isBot && phase.pending[player.id] !== undefined)?.id ?? null;
    case 'robber':
    case 'steal': {
      const player = players.find((candidate) => candidate.id === phase.playerId);
      return player?.isBot ? player.id : null;
    }
    case 'turn': {
      for (const trade of trades) {
        const responder = players.find((player) =>
          player.isBot && isTradeResponder(state, trade, player.id) && trade.responses[player.id] === undefined,
        );
        if (responder) return responder.id;
      }
      const player = players.find((candidate) => candidate.id === phase.playerId);
      return player?.isBot ? player.id : null;
    }
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}
