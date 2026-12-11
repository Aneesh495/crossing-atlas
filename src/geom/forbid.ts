import { ib } from '../core/int.ts';
import { ceilDiv, floorDiv } from '../core/rational.ts';

/** Inclusive start, exclusive end, in integer ticks. */
export interface TickSpan {
  readonly lo: number;
  readonly hi: number;
}

function norm(n: bigint, d: bigint): { n: bigint; d: bigint } {
  if (d < 0n) return { n: -n, d: -d };
  return { n, d };
}

/**
 * Ticks in [t0, t1) during which the moving half-open interval
 * [origin + speed * t, origin + speed * t + length)
 * overlaps the static half-open interval [left, right).
 * A tick is included when the overlap meets the half-open tick window [τ, τ+1).
 */
export function overlapTickSpans(
  origin: number,
  speed: number,
  length: number,
  left: number,
  right: number,
  t0: number,
  t1: number,
): TickSpan[] {
  if (length <= 0 || right <= left || t1 <= t0) return [];
  const openLo = left - length - origin;
  const openHi = right - origin;
  if (openLo >= openHi) return [];
  if (speed === 0) {
    return openLo < 0 && openHi > 0 ? [{ lo: t0, hi: t1 }] : [];
  }
  // openLo < speed * t < openHi
  const loNum = speed > 0 ? ib(openLo) : ib(openHi);
  const hiNum = speed > 0 ? ib(openHi) : ib(openLo);
  const den = ib(speed);
  const lower = norm(loNum - den, den);
  const upper = norm(hiNum, den);
  const first = floorDiv(lower.n, lower.d) + 1n;
  const last = ceilDiv(upper.n, upper.d) - 1n;
  let start = Number(first);
  let end = Number(last) + 1;
  if (start < t0) start = t0;
  if (end > t1) end = t1;
  if (start >= end) return [];
  return [{ lo: start, hi: end }];
}

export function mergeSpans(spans: readonly TickSpan[]): TickSpan[] {
  const ordered = spans.filter((span) => span.hi > span.lo).slice().sort((a, b) => a.lo - b.lo || a.hi - b.hi);
  const merged: TickSpan[] = [];
  for (const span of ordered) {
    const prev = merged[merged.length - 1];
    if (!prev || span.lo > prev.hi) merged.push({ lo: span.lo, hi: span.hi });
    else if (span.hi > prev.hi) merged[merged.length - 1] = { lo: prev.lo, hi: span.hi };
  }
  return merged;
}

export function complementSpans(spans: readonly TickSpan[], lo: number, hi: number): TickSpan[] {
  const merged = mergeSpans(spans);
  const out: TickSpan[] = [];
  let cursor = lo;
  for (const span of merged) {
    const start = Math.max(span.lo, lo);
    const end = Math.min(span.hi, hi);
    if (end <= lo || start >= hi) continue;
    if (start > cursor) out.push({ lo: cursor, hi: start });
    if (end > cursor) cursor = end;
  }
  if (cursor < hi) out.push({ lo: cursor, hi });
  return out;
}

export function longestSpan(spans: readonly TickSpan[]): number {
  let best = 0;
  for (const span of spans) best = Math.max(best, span.hi - span.lo);
  return best;
}

/** True when some safe span contains `need` consecutive ticks. */
export function hasRun(spans: readonly TickSpan[], need: number): boolean {
  return longestSpan(spans) >= need;
}
