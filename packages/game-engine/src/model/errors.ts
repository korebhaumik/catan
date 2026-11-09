import type { CommandErrorCode } from './types';

export class RuleError extends Error {
  readonly code: CommandErrorCode;

  constructor(code: CommandErrorCode, message: string) {
    super(message);
    this.name = 'RuleError';
    this.code = code;
  }
}

export function ruleError(code: CommandErrorCode, message: string): never {
  throw new RuleError(code, message);
}
