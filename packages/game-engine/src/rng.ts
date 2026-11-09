import type { RngState } from './model/types';

function hashString(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createRng(seed: string): RngState {
  return { value: hashString(seed) || 1 };
}

export function nextFloat(rng: RngState): number {
  rng.value = (rng.value + 0x6d2b79f5) | 0;
  let value = rng.value;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(rng: RngState, maxExclusive: number): number {
  return Math.floor(nextFloat(rng) * maxExclusive);
}

export function shuffle<T>(rng: RngState, values: readonly T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = nextInt(rng, index + 1);
    const current = result[index];
    const other = result[swapIndex];
    if (current === undefined || other === undefined) continue;
    result[index] = other;
    result[swapIndex] = current;
  }
  return result;
}

export function pick<T>(rng: RngState, values: readonly T[]): T {
  if (values.length === 0) throw new Error('Cannot pick from an empty array');
  return values[nextInt(rng, values.length)] as T;
}

export function randomResourceKey(rng: RngState, values: readonly string[]): string {
  return values[nextInt(rng, values.length)] as string;
}
