/**
 * Independent swept-overlap test. This file does not import the simulator's
 * sweep module. Both implementations are checked against the same fixtures.
 * Rectangles are half-open. A hit must occur for some t in [0, 1).
 */

interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
}

function cmp(an: bigint, ad: bigint, bn: bigint, bd: bigint): number {
  const left = an * bd;
  const right = bn * ad;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function normalize(n: bigint, d: bigint): { n: bigint; d: bigint } {
  if (d < 0n) return { n: -n, d: -d };
  return { n, d };
}

interface Cut {
  readonly n: bigint;
  readonly d: bigint;
  readonly inc: boolean;
}

/**
 * Feasible t for L < s * t, then intersected by the caller.
 * Returns null when the inequality is impossible.
 */
function cutIneq(L: bigint, s: bigint): { lo: Cut | null; hi: Cut | null } | null {
  if (s === 0n) return L < 0n ? { lo: null, hi: null } : null;
  const at = normalize(L, s);
  if (s > 0n) return { lo: { n: at.n, d: at.d, inc: false }, hi: null };
  return { lo: null, hi: { n: at.n, d: at.d, inc: false } };
}

function tighterLo(a: Cut | null, b: Cut | null): Cut | null {
  if (a === null) return b;
  if (b === null) return a;
  const order = cmp(a.n, a.d, b.n, b.d);
  if (order > 0) return a;
  if (order < 0) return b;
  return { n: a.n, d: a.d, inc: a.inc && b.inc };
}

function tighterHi(a: Cut | null, b: Cut | null): Cut | null {
  if (a === null) return b;
  if (b === null) return a;
  const order = cmp(a.n, a.d, b.n, b.d);
  if (order < 0) return a;
  if (order > 0) return b;
  return { n: a.n, d: a.d, inc: a.inc && b.inc };
}

function axisFeasible(a0: number, a1: number, aw: number, b0: number, b1: number, bw: number): { lo: Cut | null; hi: Cut | null } | null {
  if (aw <= 0 || bw <= 0) return null;
  const dA = BigInt(a1 - a0);
  const dB = BigInt(b1 - b0);
  const s = dB - dA;
  const left = cutIneq(BigInt(a0 - b0 - bw), s);
  const right = cutIneq(BigInt(b0 - a0 - aw), -s);
  if (!left || !right) return null;
  const lo = tighterLo(left.lo, right.lo);
  const hi = tighterHi(left.hi, right.hi);
  if (lo && hi) {
    const order = cmp(lo.n, lo.d, hi.n, hi.d);
    if (order > 0) return null;
    if (order === 0 && !(lo.inc && hi.inc)) return null;
  }
  return { lo, hi };
}

function clipUnit(window: { lo: Cut | null; hi: Cut | null } | null): boolean {
  if (!window) return false;
  const lo = tighterLo(window.lo, { n: 0n, d: 1n, inc: true });
  const hi = tighterHi(window.hi, { n: 1n, d: 1n, inc: false });
  if (!lo || !hi) return false;
  const order = cmp(lo.n, lo.d, hi.n, hi.d);
  if (order > 0) return false;
  if (order === 0 && !(lo.inc && hi.inc)) return false;
  return true;
}

export function oracleHit(a: Box, b: Box): boolean {
  const x = axisFeasible(a.x0, a.x1, a.w, b.x0, b.x1, b.w);
  const y = axisFeasible(a.y0, a.y1, a.h, b.y0, b.y1, b.h);
  if (!x || !y) return false;
  const both = {
    lo: tighterLo(x.lo, y.lo),
    hi: tighterHi(x.hi, y.hi),
  };
  if (both.lo && both.hi) {
    const order = cmp(both.lo.n, both.lo.d, both.hi.n, both.hi.d);
    if (order > 0) return false;
    if (order === 0 && !(both.lo.inc && both.hi.inc)) return false;
  }
  return clipUnit(both);
}
