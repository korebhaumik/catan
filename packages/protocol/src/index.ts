import { z } from 'zod';
import type {
  CommandEnvelope,
  CommandError,
  GameConfig,
  GameView,
  PlayerColor,
  PlayerInput,
  ResourceMap,
  TableSize,
} from '@catan/game-engine';
import { BOARD_MAP_IDS, DEFAULT_TABLE_SIZE, MAX_TABLE_SIZE, MAX_VICTORY_POINTS, MIN_VICTORY_POINTS, PORTRAIT_COLORS, RESOURCES, TABLE_SIZES } from '@catan/game-engine';

export const PROTOCOL_VERSION = 1;

export const ROOM_CODE_LENGTH = 5;
export const MAX_TURN_SECONDS = 600;
export const MAX_BOARD_SEED_LENGTH = 48;
/** Spectators a room keeps at once, counting ones that dropped and may reconnect. */
export const MAX_ROOM_SPECTATORS = 24;

export function minimumRoomPlayers(capacity: TableSize): TableSize {
  return capacity === DEFAULT_TABLE_SIZE ? 3 : capacity;
}

export const resourceSchema = z.enum(RESOURCES);

export const resourceMapSchema = z.object({
  wood: z.number().int().min(0),
  brick: z.number().int().min(0),
  sheep: z.number().int().min(0),
  wheat: z.number().int().min(0),
  ore: z.number().int().min(0),
});

export const partialResourceMapSchema = z
  .object({
    wood: z.number().int().min(0).optional(),
    brick: z.number().int().min(0).optional(),
    sheep: z.number().int().min(0).optional(),
    wheat: z.number().int().min(0).optional(),
    ore: z.number().int().min(0).optional(),
  })
  .transform((value) => {
    const result: Partial<ResourceMap> = {};
    for (const resource of RESOURCES) {
      const amount = value[resource];
      if (amount !== undefined) result[resource] = amount;
    }
    return result;
  });

const idSchema = z.string().min(1).max(128);

export const gameCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('placeSetupSettlement'), vertexId: idSchema }),
  z.object({ type: z.literal('placeSetupRoad'), edgeId: idSchema }),
  z.object({ type: z.literal('rollDice') }),
  z.object({ type: z.literal('buildRoad'), edgeId: idSchema }),
  z.object({ type: z.literal('buildSettlement'), vertexId: idSchema }),
  z.object({ type: z.literal('buildCity'), vertexId: idSchema }),
  z.object({ type: z.literal('buyDevCard') }),
  z.object({ type: z.literal('playKnight') }),
  z.object({ type: z.literal('playRoadBuilding') }),
  z.object({
    type: z.literal('playYearOfPlenty'),
    resources: z.tuple([resourceSchema, resourceSchema]),
  }),
  z.object({ type: z.literal('playMonopoly'), resource: resourceSchema }),
  z.object({
    type: z.literal('maritimeTrade'),
    give: resourceSchema,
    receive: resourceSchema,
  }),
  z.object({
    type: z.literal('offerTrade'),
    offer: resourceMapSchema,
    request: resourceMapSchema,
    any: z.object({ side: z.enum(['offer', 'request']), count: z.number().int().min(1).max(99) }).optional(),
  }),
  z.object({
    type: z.literal('respondTrade'),
    offerId: idSchema,
    accept: z.boolean(),
    choice: resourceMapSchema.optional(),
  }),
  z.object({
    type: z.literal('confirmTrade'),
    offerId: idSchema,
    partnerId: idSchema,
    choice: resourceMapSchema.optional(),
  }),
  z.object({ type: z.literal('cancelTrade'), offerId: idSchema }),
  z.object({ type: z.literal('discard'), resources: partialResourceMapSchema }),
  z.object({ type: z.literal('moveRobber'), hexId: idSchema }),
  z.object({ type: z.literal('steal'), targetPlayerId: idSchema }),
  z.object({ type: z.literal('endTurn') }),
]);

export const gameConfigPatchSchema = z.object({
  mapId: z.enum(BOARD_MAP_IDS).optional(),
  victoryPoints: z.number().int().min(MIN_VICTORY_POINTS).max(MAX_VICTORY_POINTS).optional(),
  hideBankCounts: z.boolean().optional(),
  bankScarcity: z.boolean().optional(),
  friendlyRobber: z.boolean().optional(),
  hiddenVictoryPoints: z.boolean().optional(),
  allowDomesticTrade: z.boolean().optional(),
  allowTradeBeforeRoll: z.boolean().optional(),
  discardLimit: z.number().int().min(5).max(12).optional(),
});

export type GameConfigPatch = z.infer<typeof gameConfigPatchSchema>;

const nameSchema = z.string().trim().min(1).max(24);

const roomCodeSchema = z
  .string()
  .trim()
  .min(ROOM_CODE_LENGTH)
  .max(ROOM_CODE_LENGTH)
  .transform((value) => value.toUpperCase());

const tokenSchema = z.string().min(16).max(256);

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('auth'),
    token: tokenSchema.optional(),
    name: nameSchema.optional(),
  }),
  z.object({
    type: z.literal('createRoom'),
    name: nameSchema,
    color: z.enum(PORTRAIT_COLORS).optional(),
    config: gameConfigPatchSchema.optional(),
    capacity: z.literal(TABLE_SIZES).optional(),
  }),
  z.object({
    type: z.literal('joinRoom'),
    roomCode: roomCodeSchema,
    name: nameSchema,
    color: z.enum(PORTRAIT_COLORS).optional(),
    /** Watch instead of taking a seat. Games already under way always seat newcomers as spectators. */
    spectate: z.boolean().optional(),
  }),
  z.object({ type: z.literal('leaveRoom') }),
  z.object({ type: z.literal('addBot') }),
  z.object({ type: z.literal('removeBot'), playerId: idSchema }),
  z.object({
    type: z.literal('updateRoomOptions'),
    config: gameConfigPatchSchema,
    boardSeed: z.string().trim().max(MAX_BOARD_SEED_LENGTH),
    /** Zero turns every timer off, including the roll and robber ones. */
    turnSeconds: z.number().int().min(0).max(MAX_TURN_SECONDS),
    rollSeconds: z.number().int().min(1).max(MAX_TURN_SECONDS).optional(),
    robberSeconds: z.number().int().min(1).max(MAX_TURN_SECONDS).optional(),
    bots: z.array(z.object({ playerId: idSchema, name: nameSchema })).max(MAX_TABLE_SIZE - 1),
  }),
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('rematch') }),
  z.object({ type: z.literal('pauseVote'), paused: z.boolean(), vote: z.boolean() }),
  z.object({
    type: z.literal('command'),
    commandId: idSchema,
    command: gameCommandSchema,
  }),
  z.object({ type: z.literal('requestReplay') }),
  z.object({ type: z.literal('ping'), at: z.number().finite() }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomPlayerView {
  id: string;
  name: string;
  seat: number;
  color: PlayerColor;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface RoomSpectatorView {
  id: string;
  name: string;
  connected: boolean;
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  hostId: string;
  capacity?: TableSize;
  players: RoomPlayerView[];
  /** Watchers without a seat. They receive the public game view and cannot send commands. */
  spectators?: RoomSpectatorView[];
  config: GameConfigPatch;
  boardSeed: string;
  turnSeconds: number;
  rollSeconds?: number;
  robberSeconds?: number;
  canStart: boolean;
  createdAt: number;
  startedAt: number | null;
}

export interface ReplayData {
  gameId: string;
  seed: string;
  boardSeed?: string;
  config: GameConfig;
  players: PlayerInput[];
  commands: CommandEnvelope[];
}

export interface PauseView {
  paused: boolean;
  remainingTurnMs: number | null;
  vote?: { count: number; required: number; voted: boolean };
}

export type ServerErrorCode =
  | 'BAD_MESSAGE'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'PORTRAIT_TAKEN'
  | 'NOT_IN_ROOM'
  | 'NOT_HOST'
  | 'GAME_NOT_STARTED'
  | 'GAME_IN_PROGRESS'
  | 'INVALID_STATE'
  | 'UNKNOWN';

export type ServerMessage =
  | {
      type: 'welcome';
      protocolVersion: number;
      token: string;
      playerId: string;
      name: string | null;
      roomCode: string | null;
    }
  | { type: 'room'; room: RoomView }
  | { type: 'leftRoom' }
  /** `turnDeadline` belongs to the current step: roll, discard, robber or the turn itself. */
  | { type: 'view'; view: GameView; turnDeadline?: number | null; pause?: PauseView }
  | { type: 'commandRejected'; commandId: string; error: CommandError }
  | { type: 'error'; code: ServerErrorCode; message: string }
  | { type: 'replay'; replay: ReplayData }
  | { type: 'pong'; at: number };

export function parseClientMessage(raw: string): ClientMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = clientMessageSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

export function parseServerMessage(raw: string): ServerMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) return null;
  return parsed as ServerMessage;
}

export function serializeMessage(message: ClientMessage | ServerMessage): string {
  return JSON.stringify(message);
}
