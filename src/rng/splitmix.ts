import { AtlasError } from '../core/error.ts';

const MASK = (1n << 64n) - 1n;
const GAMMA = 0x9e3779b97f4a7c15n;

/** SplitMix64. The state and the output are unsigned 64-bit values. */
export interface Rng {
  state: bigint;
}

export function rngFromState(state: bigint): Rng {
  return { state: state & MASK };
}

export function rngFromSeed(seed: bigint): Rng {
  // Mix the seed once so a zero seed is not a fixed point of the increment.
  return rngFromState(seed + GAMMA);
}

export function nextU64(rng: Rng): bigint {
  rng.state = (rng.state + GAMMA) & MASK;
  let z = rng.state;
  z = (z ^ (z >> 30n)) & MASK;
  z = (z * 0xbf58476d1ce4e5b9n) & MASK;
  z = (z ^ (z >> 27n)) & MASK;
  z = (z * 0x94d049bb133111ebn) & MASK;
  z = (z ^ (z >> 31n)) & MASK;
  return z;
}

/** Integer in [0, bound). bound must fit in 31 bits. */
export function nextInt(rng: Rng, bound: number): number {
  if (!Number.isInteger(bound) || bound <= 0 || bound > 0x7fffffff) {
    throw new AtlasError('rng', `bad bound ${bound}`);
  }
  // Rejection sampling keeps the residue uniform.
  const limit = 0x100000000n;
  const b = BigInt(bound);
  const max = limit - (limit % b);
  let value = nextU64(rng) & 0xffffffffn;
  while (value >= max) value = nextU64(rng) & 0xffffffffn;
  return Number(value % b);
}

export function nextRange(rng: Rng, lo: number, hi: number): number {
  if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || hi < lo) {
    throw new AtlasError('rng', `range ${lo}..${hi}`);
  }
  return lo + nextInt(rng, hi - lo + 1);
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new AtlasError('rng', 'empty pick');
  const item = items[nextInt(rng, items.length)];
  if (item === undefined) throw new AtlasError('rng', 'pick missed');
  return item;
}

export function stateDecimal(rng: Rng): string {
  return rng.state.toString(10);
}

export function seedDecimal(seed: bigint): string {
  return (seed & MASK).toString(10);
}

export function parseDecimal(text: string): bigint {
  if (!/^\d+$/.test(text)) throw new AtlasError('rng', `bad decimal ${text}`);
  return BigInt(text);
}
