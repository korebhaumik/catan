import type { CommandEnvelope, GameState } from '../model/types';
import { applyCommand } from './applyCommand';
import { createGame, type CreateGameOptions } from './createGame';

/** Rebuild a saved game's initial state, preserving unversioned legacy configs. */
export function createReplayGame(options: CreateGameOptions): GameState {
  const state = createGame({
    ...options,
    config: { ...options.config, rulesVersion: options.config?.rulesVersion ?? 1 },
  });
  if (options.config?.rulesVersion === undefined) delete state.config.rulesVersion;
  return state;
}

export interface ReplayResult {
  state: GameState;
  error: string | null;
}

export function replayCommands(initial: GameState, commands: CommandEnvelope[]): ReplayResult {
  let state = initial;
  for (const envelope of commands) {
    const result = applyCommand(state, envelope.playerId, envelope.command);
    if (!result.ok) {
      return { state, error: result.error.message };
    }
    state = result.state;
  }
  return { state, error: null };
}

export function stateHash(state: GameState): string {
  const { log: _log, ...rest } = state;
  return JSON.stringify(rest);
}
