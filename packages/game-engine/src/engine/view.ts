import type {
  GameEvent,
  GameState,
  GameView,
  PlayerId,
  PublicPlayer,
  ResourceMap,
  TradeOffer,
} from '../model/types';
import { resourceTotal } from '../model/resources';
import {
  calculatePublicVictoryPoints,
  calculateVictoryPoints,
} from '../rules/scoring';
import { countPlayerSettlements, countPlayerCities, countPlayerRoads, PIECE_LIMITS } from '../rules/placement';
import { getLegalHints } from './legal';
import { summarizeMatch } from './matchStats';

function publicPlayer(state: GameState, playerId: PlayerId): PublicPlayer {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error('Unknown player');
  return {
    id: player.id,
    seat: player.seat,
    name: player.name,
    color: player.color,
    isBot: player.isBot,
    resourceCount: resourceTotal(player.resources),
    devCardCount: player.devCards.length,
    publicVictoryPoints: state.config.rulesVersion === 2 && state.config.hiddenVictoryPoints === false
      ? calculateVictoryPoints(state, playerId)
      : calculatePublicVictoryPoints(state, playerId),
    roadsLeft: Math.max(0, PIECE_LIMITS.roads - countPlayerRoads(state.board, playerId)),
    settlementsLeft: Math.max(0, PIECE_LIMITS.settlements - countPlayerSettlements(state.board, playerId)),
    citiesLeft: Math.max(0, PIECE_LIMITS.cities - countPlayerCities(state.board, playerId)),
    knightsPlayed: player.knightsPlayed,
    connected: player.connected,
  };
}

/** The cards somebody names for a "?" hint at their hand, so only they and the proposer see them. */
function visibleTrade(trade: TradeOffer, viewerId: PlayerId | null): TradeOffer {
  if (!trade.choices || trade.proposer === viewerId) return trade;
  const own = viewerId ? trade.choices[viewerId] : undefined;
  return { ...trade, choices: viewerId && own ? { [viewerId]: own } : {} };
}

function redactEvent(event: GameEvent, viewerId: PlayerId | null): GameEvent {
  const { resultsOnly: _resultsOnly, ...visible } = event;
  if (!visible.privateTo || (viewerId && visible.privateTo.includes(viewerId))) {
    return event.resultsOnly ? visible : event;
  }
  const { data: _data, privateTo: _privateTo, ...publicEvent } = visible;
  return publicEvent;
}

export interface ViewOptions {
  /** Send only the newest log events. Online clients render a short journal and diff by `seq`. */
  logLimit?: number;
}

export function toView(state: GameState, viewerId: PlayerId | null, options: ViewOptions = {}): GameView {
  const viewer = viewerId ? state.players.find((player) => player.id === viewerId) : null;
  const me = viewer
    ? {
        id: viewer.id,
        resources: { ...viewer.resources } as ResourceMap,
        devCards: viewer.devCards.map((card) => ({
          ...card,
          playable:
            state.phase.kind === 'turn' &&
            state.phase.playerId === viewer.id &&
            !state.turn.devCardPlayed &&
            card.type !== 'victoryPoint' &&
            card.boughtOnTurn < state.turnNumber,
        })),
        totalVictoryPoints: calculateVictoryPoints(state, viewer.id),
      }
    : null;

  return {
    schemaVersion: 1,
    gameId: state.gameId,
    seq: state.seq,
    config: state.config,
    viewerId,
    board: state.board,
    ...(state.config.hideBankCounts === false
      ? { bank: { ...state.bank }, devCardsRemaining: state.devDeck.length }
      : {}),
    players: state.players.map((player) => publicPlayer(state, player.id)),
    me,
    turn: state.turn,
    turnNumber: state.turnNumber,
    phase: state.phase,
    trades: state.trades.map((trade) => visibleTrade(trade, viewerId)),
    trade: state.trades.find((trade) => !trade.any) ?? null,
    awards: state.awards,
    lastDice: state.lastDice,
    log: (options.logLimit === undefined ? state.log : state.log.slice(-options.logLimit))
      .map((event) => redactEvent(event, viewerId)),
    legal: getLegalHints(state, viewerId),
    winnerId: state.winnerId,
    ...(state.phase.kind === 'gameOver' ? { results: summarizeMatch(state) } : {}),
  };
}
