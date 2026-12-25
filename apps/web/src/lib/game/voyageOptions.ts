import {
  BOARD_MAP_IDS,
  DEFAULT_CONFIG,
  DEFAULT_ROBBER_SECONDS,
  DEFAULT_ROLL_SECONDS,
  MAX_VICTORY_POINTS,
  MIN_VICTORY_POINTS,
  type BoardMapId,
  type GameConfig,
  type TurnTimers,
} from '@catan/game-engine';
import { MAX_BOARD_SEED_LENGTH, MAX_TURN_SECONDS } from '@catan/protocol';

export type VoyageRules = Required<Pick<GameConfig, 'victoryPoints' | 'hideBankCounts' | 'friendlyRobber' | 'allowDomesticTrade'>>;

export type VoyageOptions = TurnTimers & {
  rules: VoyageRules;
  mapId: BoardMapId | undefined;
  seed: string;
};

export function voyageRules(config: Partial<VoyageRules> = {}): VoyageRules {
  return {
    victoryPoints: config.victoryPoints ?? DEFAULT_CONFIG.victoryPoints,
    hideBankCounts: config.hideBankCounts ?? (DEFAULT_CONFIG.hideBankCounts !== false),
    friendlyRobber: config.friendlyRobber ?? DEFAULT_CONFIG.friendlyRobber,
    allowDomesticTrade: config.allowDomesticTrade ?? DEFAULT_CONFIG.allowDomesticTrade,
  };
}

const booleanRules = ['hideBankCounts', 'friendlyRobber', 'allowDomesticTrade'] as const;

function readInteger(value: string | null, min: number, max: number, fallback: number): number {
  const number = value?.trim() ? Number(value) : NaN;
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
}

export const DEFAULT_LOCAL_TURN_SECONDS = 60;

export function readVoyageOptions(params: URLSearchParams): VoyageOptions {
  const rules = voyageRules();
  rules.victoryPoints = readInteger(params.get('victoryPoints'), MIN_VICTORY_POINTS, MAX_VICTORY_POINTS, rules.victoryPoints);
  for (const key of booleanRules) {
    const value = params.get(key);
    if (value === 'true' || value === 'false') rules[key] = value === 'true';
  }
  return {
    rules,
    mapId: BOARD_MAP_IDS.find((id) => id === params.get('map')),
    seed: params.get('seed')?.trim().slice(0, MAX_BOARD_SEED_LENGTH) ?? '',
    turnSeconds: readInteger(params.get('turnSeconds'), 0, MAX_TURN_SECONDS, DEFAULT_LOCAL_TURN_SECONDS),
    rollSeconds: readInteger(params.get('rollSeconds'), 1, MAX_TURN_SECONDS, DEFAULT_ROLL_SECONDS),
    robberSeconds: readInteger(params.get('robberSeconds'), 1, MAX_TURN_SECONDS, DEFAULT_ROBBER_SECONDS),
  };
}

export function writeVoyageOptions(params: URLSearchParams, { rules, mapId, seed, turnSeconds, rollSeconds, robberSeconds }: VoyageOptions): void {
  if (mapId) params.set('map', mapId);
  if (seed) params.set('seed', seed);
  params.set('turnSeconds', String(turnSeconds));
  params.set('rollSeconds', String(rollSeconds));
  params.set('robberSeconds', String(robberSeconds));
  params.set('victoryPoints', String(rules.victoryPoints));
  for (const key of booleanRules) params.set(key, String(rules[key]));
}
