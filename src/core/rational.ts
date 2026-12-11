import { AtlasError } from './error.ts';

/** Rational in lowest terms. The denominator is always positive. */
export interface Rat {
  readonly n: bigint;
  readonly d: bigint;
}

export function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

export function rat(n: bigint, d: bigint): Rat {
  if (d === 0n) throw new AtlasError('rational', 'zero denominator');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n < 0n ? -n : n, d);
  return { n: n / g, d: d / g };
}

export function cmpRat(a: Rat, b: Rat): number {
  const left = a.n * b.d;
  const right = b.n * a.d;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function ratToNumber(a: Rat): number {
  return Number(a.n) / Number(a.d);
}

/** Floor of n/d. d must be positive. */
export function floorDiv(n: bigint, d: bigint): bigint {
  if (d <= 0n) throw new AtlasError('rational', 'floorDiv denominator');
  if (n >= 0n) return n / d;
  return -((-n + d - 1n) / d);
}

/** Ceil of n/d. d must be positive. */
export function ceilDiv(n: bigint, d: bigint): bigint {
  if (d <= 0n) throw new AtlasError('rational', 'ceilDiv denominator');
  if (n >= 0n) return (n + d - 1n) / d;
  return -((-n) / d);
}
