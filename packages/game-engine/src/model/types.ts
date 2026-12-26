export const RESOURCES = ['wood', 'brick', 'sheep', 'wheat', 'ore'] as const;

export type Resource = (typeof RESOURCES)[number];
export type ResourceMap = Record<Resource, number>;

export type Terrain =
  | 'forest'
  | 'hill'
  | 'pasture'
  | 'field'
  | 'mountain'
  | 'desert';

export type DevCardType =
  | 'knight'
  | 'victoryPoint'
  | 'roadBuilding'
  | 'yearOfPlenty'
  | 'monopoly';

export const PORTRAIT_COLORS = ['red', 'teal', 'purple', 'orange', 'green', 'blue'] as const;
export type PortraitColor = (typeof PORTRAIT_COLORS)[number];
export type PlayerColor = PortraitColor | 'white' | 'brown';
export const DEFAULT_TABLE_SIZE = 4;
export const MAX_TABLE_SIZE = 6;
export const TABLE_SIZES = [3, DEFAULT_TABLE_SIZE, 5, MAX_TABLE_SIZE] as const;
export type TableSize = (typeof TABLE_SIZES)[number];
export const BOARD_MAP_IDS = ['classic', 'expanded', 'lagoon', 'long-coast', 'peninsula', 'highlands'] as const;
export type BoardMapId = (typeof BOARD_MAP_IDS)[number];

export type PlayerId = string;
export type HexId = string;
export type VertexId = string;
export type EdgeId = string;
export type PortId = string;

export interface Hex {
  id: HexId;
  q: number;
  r: number;
  x: number;
  y: number;
  terrain: Terrain;
  token: number | null;
}

export interface Vertex {
  id: VertexId;
  x: number;
  y: number;
  hexes: HexId[];
  edges: EdgeId[];
}

export interface Edge {
  id: EdgeId;
  v1: VertexId;
  v2: VertexId;
  hexes: HexId[];
}

export interface Port {
  id: PortId;
  edgeId: EdgeId;
  vertices: [VertexId, VertexId];
  ratio: 2 | 3;
  resource?: Resource;
  x: number;
  y: number;
}

export interface Building {
  playerId: PlayerId;
  kind: 'settlement' | 'city';
}

export interface BoardState {
  hexes: Record<HexId, Hex>;
  vertices: Record<VertexId, Vertex>;
  edges: Record<EdgeId, Edge>;
  ports: Record<PortId, Port>;
  buildings: Record<VertexId, Building>;
  roads: Record<EdgeId, PlayerId>;
  robberHex: HexId;
}

export interface GameConfig {
  // Missing on historical games/replays: retain version 1 behavior.
  rulesVersion?: 1 | 2;
  playerCount: number;
  mapId?: BoardMapId;
  victoryPoints: number;
  hideBankCounts?: boolean;
  bankScarcity: boolean;
  friendlyRobber: boolean;
  hiddenVictoryPoints: boolean;
  allowDomesticTrade: boolean;
  allowOffersToActiveBot?: boolean;
  // Older replay configs leave declined offers open until the proposer cancels.
  closeDeclinedTrades?: boolean;
  // Open offers each player may have. Missing on older replays: one offer for the whole table.
  maxOpenTrades?: number;
  // Offers may ask for or promise "any card". Missing on older replays.
  anyCardTrades?: boolean;
  allowTradeBeforeRoll: boolean;
  discardLimit: number;
}

export interface PlayerInput {
  id: PlayerId;
  name: string;
  color: PlayerColor;
  isBot?: boolean;
}

export interface DevCardInstance {
  id: string;
  type: DevCardType;
  boughtOnTurn: number;
}

export interface PlayerState {
  id: PlayerId;
  seat: number;
  name: string;
  color: PlayerColor;
  isBot: boolean;
  resources: ResourceMap;
  devCards: DevCardInstance[];
  knightsPlayed: number;
  connected: boolean;
}

export interface TurnState {
  playerId: PlayerId;
  hasRolled: boolean;
  devCardPlayed: boolean;
  freeRoads: number;
}

export type SetupStep = 'settlement' | 'road';

export type Phase =
  | {
      kind: 'setup';
      round: 1 | 2;
      seatIndex: number;
      step: SetupStep;
      lastSettlement: VertexId | null;
    }
  | {
      kind: 'turn';
      playerId: PlayerId;
      hasRolled: boolean;
      devCardPlayed: boolean;
      freeRoads: number;
    }
  | {
      kind: 'discard';
      pending: Record<PlayerId, number>;
    }
  | {
      kind: 'robber';
      playerId: PlayerId;
      reason: 'seven' | 'knight';
    }
  | {
      kind: 'steal';
      playerId: PlayerId;
      hexId: HexId;
      candidates: PlayerId[];
      reason: 'seven' | 'knight';
    }
  | {
      kind: 'gameOver';
      winnerId: PlayerId;
    };

/** Cards an offer leaves open ("?"). Whoever answers it names them; the proposer then confirms. */
export interface AnyCards {
  /** `offer`: the proposer gives them. `request`: the proposer receives them. */
  side: 'offer' | 'request';
  count: number;
}

export interface TradeOffer {
  id: string;
  proposer: PlayerId;
  offer: ResourceMap;
  request: ResourceMap;
  responses: Record<PlayerId, 'accepted' | 'declined'>;
  any?: AnyCards;
  /** Cards each accepting player named for `any`. Views show them only to that player and the proposer. */
  choices?: Record<PlayerId, ResourceMap>;
}

export interface Awards {
  longestRoad: PlayerId | null;
  largestArmy: PlayerId | null;
}

export interface RngState {
  value: number;
}

export interface GameState {
  schemaVersion: 1;
  gameId: string;
  config: GameConfig;
  seed: string;
  rng: RngState;
  board: BoardState;
  players: PlayerState[];
  bank: ResourceMap;
  devDeck: DevCardType[];
  devCardCounter: number;
  turnNumber: number;
  turn: TurnState;
  phase: Phase;
  /** Open offers, oldest first. */
  trades: TradeOffer[];
  awards: Awards;
  winnerId: PlayerId | null;
  lastDice: [number, number] | null;
  seq: number;
  log: GameEvent[];
}

export type GameEventType =
  | 'gameCreated'
  | 'setupSettlementPlaced'
  | 'setupRoadPlaced'
  | 'turnStarted'
  | 'diceRolled'
  | 'resourcesProduced'
  | 'discardRequired'
  | 'resourcesDiscarded'
  | 'robberMoved'
  | 'resourceStolen'
  | 'roadBuilt'
  | 'settlementBuilt'
  | 'cityBuilt'
  | 'devCardBought'
  | 'devCardPlayed'
  | 'knightPlayed'
  | 'roadBuildingStarted'
  | 'yearOfPlentyUsed'
  | 'monopolyUsed'
  | 'maritimeTrade'
  | 'tradeOffered'
  | 'tradeAccepted'
  | 'tradeDeclined'
  | 'tradeCompleted'
  | 'tradeCancelled'
  | 'longestRoadChanged'
  | 'largestArmyChanged'
  | 'turnEnded'
  | 'gameWon';

export interface GameEvent {
  seq: number;
  type: GameEventType;
  message: string;
  playerId?: PlayerId;
  data?: Record<string, unknown>;
  privateTo?: PlayerId[];
  resultsOnly?: { monopolyLosses: Record<PlayerId, number> };
}

export interface MatchPlayerStats {
  vp: { settlements: number; cities: number; cards: number; road: number; army: number; total: number };
  gained: ResourceMap;
  blocked: ResourceMap;
  stolen: number;
  discarded: number;
  monopolyGained: number;
  monopolyLost: number | null;
  plenty: number;
  trades: { players: number; bank: number; ports: number };
  rolls: number;
  sevens: number;
  robberMoves: number;
  targets: Record<PlayerId, { placements: number; stolen: number }>;
  bought: Record<DevCardType, number>;
  played: Record<DevCardType, number>;
  built: { settlements: number; cities: number; roads: number };
  longestRoad: number;
  knights: number;
}

export interface MatchStats {
  players: Record<PlayerId, MatchPlayerStats>;
  dice: number[];
  progression: { turn: number; scores: Record<PlayerId, number> }[];
  awards: { turn: number; message: string }[];
}

export type GameCommand =
  | { type: 'placeSetupSettlement'; vertexId: VertexId }
  | { type: 'placeSetupRoad'; edgeId: EdgeId }
  | { type: 'rollDice' }
  | { type: 'buildRoad'; edgeId: EdgeId }
  | { type: 'buildSettlement'; vertexId: VertexId }
  | { type: 'buildCity'; vertexId: VertexId }
  | { type: 'buyDevCard' }
  | { type: 'playKnight' }
  | { type: 'playRoadBuilding' }
  | { type: 'playYearOfPlenty'; resources: [Resource, Resource] }
  | { type: 'playMonopoly'; resource: Resource }
  | { type: 'maritimeTrade'; give: Resource; receive: Resource }
  | { type: 'offerTrade'; offer: ResourceMap; request: ResourceMap; any?: AnyCards | undefined }
  /** `choice` names the cards for an offer with `any`. */
  | { type: 'respondTrade'; offerId: string; accept: boolean; choice?: ResourceMap | undefined }
  /** `choice` repeats the partner's cards, so a late change of mind cannot slip through. */
  | { type: 'confirmTrade'; offerId: string; partnerId: PlayerId; choice?: ResourceMap | undefined }
  | { type: 'cancelTrade'; offerId: string }
  | { type: 'discard'; resources: Partial<ResourceMap> }
  | { type: 'moveRobber'; hexId: HexId }
  | { type: 'steal'; targetPlayerId: PlayerId }
  | { type: 'endTurn' };

export type CommandErrorCode =
  | 'NOT_YOUR_TURN'
  | 'WRONG_PHASE'
  | 'INVALID_COMMAND'
  | 'INSUFFICIENT_RESOURCES'
  | 'INVALID_PLACEMENT'
  | 'PIECE_LIMIT'
  | 'CARD_NOT_PLAYABLE'
  | 'TRADE_INVALID'
  | 'BANK_EMPTY'
  | 'GAME_OVER'
  | 'INVARIANT';

export interface CommandError {
  code: CommandErrorCode;
  message: string;
}

export type CommandResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: CommandError };

export interface LegalBuildHints {
  roads: EdgeId[];
  settlements: VertexId[];
  cities: VertexId[];
}

export interface LegalSetupHints {
  settlements: VertexId[];
  roads: EdgeId[];
}

export interface LegalHints {
  commands: GameCommand[];
  build: LegalBuildHints;
  setup: LegalSetupHints;
  robberHexes: HexId[];
  stealTargets: PlayerId[];
  discardAmount: number | null;
  playableDevCardIds: string[];
  canRespondToTrade: boolean;
}

export interface PublicPlayer {
  id: PlayerId;
  seat: number;
  name: string;
  color: PlayerColor;
  isBot: boolean;
  resourceCount: number;
  devCardCount: number;
  publicVictoryPoints: number;
  roadsLeft: number;
  settlementsLeft: number;
  citiesLeft: number;
  knightsPlayed: number;
  connected: boolean;
}

export interface PrivatePlayer {
  id: PlayerId;
  resources: ResourceMap;
  devCards: Array<DevCardInstance & { playable: boolean }>;
  totalVictoryPoints: number;
}

export interface GameView {
  schemaVersion: 1;
  gameId: string;
  seq: number;
  config: GameConfig;
  viewerId: PlayerId | null;
  board: BoardState;
  bank?: ResourceMap;
  devCardsRemaining?: number;
  players: PublicPlayer[];
  me: PrivatePlayer | null;
  turn: TurnState;
  turnNumber: number;
  phase: Phase;
  /** Open offers, oldest first. */
  trades: TradeOffer[];
  /** The oldest open offer, for browser tabs that predate `trades`. */
  trade?: TradeOffer | null;
  awards: Awards;
  lastDice: [number, number] | null;
  log: GameEvent[];
  legal: LegalHints;
  winnerId: PlayerId | null;
  results?: MatchStats;
  matchDurationMs?: number;
}

export interface CommandEnvelope {
  commandId: string;
  playerId: PlayerId;
  command: GameCommand;
}
