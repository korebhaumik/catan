import type { GameConfig, GameState, PlayerInput, PlayerState } from '../model/types';
import { createRng } from '../rng';
import { createBoard } from '../board/topology';
import { emptyResources } from '../model/resources';
import { createDevDeck } from '../rules/development';

export const MIN_VICTORY_POINTS = 5;
export const MAX_VICTORY_POINTS = 20;

export const DEFAULT_CONFIG: GameConfig = {
  playerCount: 4,
  victoryPoints: 10,
  hideBankCounts: true,
  bankScarcity: true,
  friendlyRobber: false,
  hiddenVictoryPoints: true,
  allowDomesticTrade: true,
  allowTradeBeforeRoll: false,
  discardLimit: 7,
};

export interface CreateGameOptions {
  gameId?: string;
  seed?: string;
  boardSeed?: string;
  config?: Partial<GameConfig>;
  players: PlayerInput[];
}

export function createGame(options: CreateGameOptions): GameState {
  const config: GameConfig = { ...DEFAULT_CONFIG, ...options.config, playerCount: options.players.length };
  if (options.players.length < 2 || options.players.length > 4) {
    throw new Error('Catan requires 2-4 players');
  }
  const seed = options.seed ?? `${Date.now()}-${Math.random()}`;
  const rng = createRng(seed);
  const board = createBoard(options.boardSeed ? createRng(options.boardSeed) : rng);
  const bank = { wood: 19, brick: 19, sheep: 19, wheat: 19, ore: 19 };
  const players: PlayerState[] = options.players.map((player, seat) => ({
    id: player.id,
    seat,
    name: player.name,
    color: player.color,
    isBot: player.isBot ?? false,
    resources: emptyResources(),
    devCards: [],
    knightsPlayed: 0,
    connected: true,
  }));

  const firstPlayer = players[0]?.id;
  if (!firstPlayer) throw new Error('No players');

  return {
    schemaVersion: 1,
    gameId: options.gameId ?? `game-${seed}`,
    config,
    seed,
    rng,
    board,
    players,
    bank,
    devDeck: createDevDeck(rng),
    devCardCounter: 0,
    turnNumber: 0,
    turn: {
      playerId: firstPlayer,
      hasRolled: false,
      devCardPlayed: false,
      freeRoads: 0,
    },
    phase: {
      kind: 'setup',
      round: 1,
      seatIndex: 0,
      step: 'settlement',
      lastSettlement: null,
    },
    trade: null,
    awards: { longestRoad: null, largestArmy: null },
    winnerId: null,
    lastDice: null,
    seq: 0,
    log: [],
  };
}
