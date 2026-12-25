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

/** Convert the exact ratio to nearest binary64, ties to even. */
export function ratToNumber(a: Rat): number {
  if (a.n === 0n) return 0;
  const n = a.n < 0n ? -a.n : a.n;
  const d = a.d;
  let e = n.toString(2).length - d.toString(2).length;
  if (e >= 0 ? n < (d << BigInt(e)) : (n << BigInt(-e)) < d) e--;
  if (e > 1023) return a.n < 0n ? -Infinity : Infinity;
  if (e < -1075) return a.n < 0n ? -0 : 0;

  // At subnormal magnitudes the quantum is fixed at 2^-1074.
  // Otherwise retain 53 significant bits before one final exact scaling.
  const power = Math.max(-1074, e - 52);
  const numerator = power < 0 ? n << BigInt(-power) : n;
  const denominator = power > 0 ? d << BigInt(power) : d;
  let significand = numerator / denominator;
  const remainder = numerator % denominator;
  const twice = remainder * 2n;
  if (twice > denominator || (twice === denominator && (significand & 1n) !== 0n)) {
    significand++;
  }
  const result = Number(significand) * 2 ** power;
  return a.n < 0n ? -result : result;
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
