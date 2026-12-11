import { ib } from '../core/int.ts';
import { cmpRat, rat, type Rat } from '../core/rational.ts';

/**
 * Linear motion of a half-open rectangle during one tick.
 * The rectangle at local time t in [0, 1] has its lower corner at
 * (x0, y0) + t * ((x1, y1) - (x0, y0)) and a constant size (w, h).
 * A hit exists only when the two rectangles overlap for some t in [0, 1).
 * Touching at an edge is not a hit. Overlap that begins at t = 1 belongs
 * to the next tick.
 */
export interface Motion {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
}

export interface Overlap {
  readonly t0: Rat;
  readonly t0Inc: boolean;
  readonly t1: Rat;
  readonly t1Inc: boolean;
}

interface Bound {
  readonly at: Rat;
  readonly inc: boolean;
}

interface Span {
  readonly lo: Bound | null;
  readonly hi: Bound | null;
  readonly empty: boolean;
}

const EMPTY: Span = { lo: null, hi: null, empty: true };
const ALL: Span = { lo: null, hi: null, empty: false };

function span(lo: Bound | null, hi: Bound | null): Span {
  if (lo && hi) {
    const c = cmpRat(lo.at, hi.at);
    if (c > 0) return EMPTY;
    if (c === 0 && !(lo.inc && hi.inc)) return EMPTY;
  }
  return { lo, hi, empty: false };
}

function maxLo(a: Bound | null, b: Bound | null): Bound | null {
  if (a === null) return b;
  if (b === null) return a;
  const c = cmpRat(a.at, b.at);
  if (c > 0) return a;
  if (c < 0) return b;
  return { at: a.at, inc: a.inc && b.inc };
}

function minHi(a: Bound | null, b: Bound | null): Bound | null {
  if (a === null) return b;
  if (b === null) return a;
  const c = cmpRat(a.at, b.at);
  if (c < 0) return a;
  if (c > 0) return b;
  return { at: a.at, inc: a.inc && b.inc };
}

function intersect(a: Span, b: Span): Span {
  if (a.empty || b.empty) return EMPTY;
  return span(maxLo(a.lo, b.lo), minHi(a.hi, b.hi));
}

/** Strict inequality L < s * t, solved for t. */
function ineq(L: bigint, s: bigint): Span {
  if (s === 0n) return L < 0n ? ALL : EMPTY;
  const at = rat(L, s);
  if (s > 0n) return span({ at, inc: false }, null);
  return span(null, { at, inc: false });
}

function axisOverlap(
  a0: number,
  a1: number,
  aw: number,
  b0: number,
  b1: number,
  bw: number,
): Span {
  if (aw <= 0 || bw <= 0) return EMPTY;
  const dA = ib(a1) - ib(a0);
  const dB = ib(b1) - ib(b0);
  const s = dB - dA;
  // A.lo(t) < B.hi(t) and B.lo(t) < A.hi(t)
  const left = ib(a0) - ib(b0) - ib(bw);
  const right = ib(b0) - ib(a0) - ib(aw);
  return intersect(ineq(left, s), ineq(right, -s));
}

const UNIT_LO: Bound = { at: rat(0n, 1n), inc: true };
const UNIT_HI: Bound = { at: rat(1n, 1n), inc: false };

/**
 * Exact overlap window inside the current tick, or null when the bodies
 * do not meet on [0, 1).
 */
export function sweptOverlap(a: Motion, b: Motion): Overlap | null {
  const both = intersect(axisOverlap(a.x0, a.x1, a.w, b.x0, b.x1, b.w), axisOverlap(a.y0, a.y1, a.h, b.y0, b.y1, b.h));
  const clipped = intersect(both, span(UNIT_LO, UNIT_HI));
  if (clipped.empty || clipped.lo === null || clipped.hi === null) return null;
  return {
    t0: clipped.lo.at,
    t0Inc: clipped.lo.inc,
    t1: clipped.hi.at,
    t1Inc: clipped.hi.inc,
  };
}

export function sweptHit(a: Motion, b: Motion): boolean {
  return sweptOverlap(a, b) !== null;
}

/** True when the motion bounding boxes are disjoint. Sound as a reject test. */
export function sweptSeparated(a: Motion, b: Motion): boolean {
  const aLeft = Math.min(a.x0, a.x1);
  const aRight = Math.max(a.x0, a.x1) + a.w;
  const bLeft = Math.min(b.x0, b.x1);
  const bRight = Math.max(b.x0, b.x1) + b.w;
  if (aRight <= bLeft || bRight <= aLeft) return true;
  const aTop = Math.min(a.y0, a.y1);
  const aBot = Math.max(a.y0, a.y1) + a.h;
  const bTop = Math.min(b.y0, b.y1);
  const bBot = Math.max(b.y0, b.y1) + b.h;
  return aBot <= bTop || bBot <= aTop;
}

/** Inclusive start is earlier than an exclusive start at the same instant. */
export function overlapEarlier(a: Overlap, b: Overlap): boolean {
  const c = cmpRat(a.t0, b.t0);
  if (c < 0) return true;
  if (c > 0) return false;
  return a.t0Inc && !b.t0Inc;
}
