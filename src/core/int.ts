import { AtlasError } from './error.ts';

export function ib(n: number): bigint {
  if (!Number.isSafeInteger(n)) {
    throw new AtlasError('integer', `expected a safe integer, got ${n}`);
  }
  return BigInt(n);
}

export function mod(n: number, m: number): number {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(m) || m <= 0) {
    throw new AtlasError('mod', `bad modulus ${n} % ${m}`);
  }
  const r = n % m;
  return r === 0 ? 0 : r < 0 ? r + m : r;
}

export function clamp(n: number, lo: number, hi: number): number {
  if (n < lo) return lo;
  if (n > hi) return hi;
  return n;
}

export function gcdNum(a: number, b: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new AtlasError('integer', `expected safe integer gcd operands, got ${a}, ${b}`);
  }
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}
