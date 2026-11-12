import type { GameConfig, GameState, PlayerInput, PlayerState } from '../model/types';
import { DEFAULT_TABLE_SIZE, MAX_TABLE_SIZE } from '../model/types';
import { createRng } from '../rng';
import { createBoard } from '../board/topology';
import { defaultBoardMap } from '../board/presets';
import { bankSupply, emptyResources } from '../model/resources';
import { createDevDeck } from '../rules/development';

export const MIN_VICTORY_POINTS = 5;
export const MAX_VICTORY_POINTS = 20;

export const DEFAULT_CONFIG: GameConfig = {
  rulesVersion: 2,
  playerCount: DEFAULT_TABLE_SIZE,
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
  if (config.rulesVersion !== 1 && config.rulesVersion !== 2) {
    throw new Error('Unsupported rules version');
  }
  if (config.playerCount < 2 || config.playerCount > MAX_TABLE_SIZE) {
    throw new Error(`Catan requires 2-${MAX_TABLE_SIZE} players`);
  }
  const expanded = config.playerCount > DEFAULT_TABLE_SIZE;
  const mapId = config.mapId ?? defaultBoardMap(config.playerCount);
  const seed = options.seed ?? `${Date.now()}-${Math.random()}`;
  const rng = createRng(seed);
  const board = createBoard(options.boardSeed ? createRng(options.boardSeed) : rng, mapId, config.playerCount, config.rulesVersion);
  const supply = bankSupply(config.playerCount);
  const bank = { wood: supply, brick: supply, sheep: supply, wheat: supply, ore: supply };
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
    devDeck: createDevDeck(rng, expanded),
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
