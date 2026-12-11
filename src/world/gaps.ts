import { BODY, BODY_HALF, HOP_TICKS } from '../core/constants.ts';
import { columnCenter } from '../core/grid.ts';
import { complementSpans, longestSpan, mergeSpans, overlapTickSpans, type TickSpan } from '../geom/forbid.ts';
import type { Pad, RailLane, Vehicle } from '../model/types.ts';
import { mod } from '../core/int.ts';

function periodicLongest(safe: readonly TickSpan[], period: number): number {
  let best = longestSpan(safe);
  const first = safe[0];
  const last = safe[safe.length - 1];
  if (first && last && safe.length > 1 && first.lo === 0 && last.hi === period) {
    best = Math.max(best, first.hi - first.lo + (last.hi - last.lo));
  }
  return best;
}

/** Longest run of ticks in one period where an idle body on `col` misses every hauler. */
export function roadSafeRun(vehicles: readonly Vehicle[], col: number, period: number): number {
  const left = columnCenter(col) - BODY_HALF;
  const right = left + BODY;
  const spans: TickSpan[] = [];
  for (const vehicle of vehicles) {
    for (let k = -4; k <= 5; k += 1) {
      spans.push(
        ...overlapTickSpans(
          vehicle.offset + k * vehicle.loop,
          vehicle.speed,
          vehicle.length,
          left,
          right,
          0,
          period,
        ),
      );
    }
  }
  return periodicLongest(complementSpans(mergeSpans(spans), 0, period), period);
}

export function roadCrossable(vehicles: readonly Vehicle[], period: number, cols: readonly number[]): boolean {
  if (period < HOP_TICKS) return false;
  return cols.every((col) => roadSafeRun(vehicles, col, period) >= HOP_TICKS);
}

export function railCrossable(lane: Pick<RailLane, 'period' | 'occupy'>): boolean {
  return lane.period - lane.occupy >= HOP_TICKS * 2 + 2;
}

/** Longest emerge run in a period. Emerge is a single contiguous block. */
export function padCrossable(pads: readonly Pad[], column: number): boolean {
  const pad = pads.find((item) => item.column === column);
  if (!pad) return false;
  return pad.emerge >= HOP_TICKS * 2 && pad.period - pad.emerge >= 0 && pad.emerge < pad.period;
}

/**
 * Ticks per period during which a periodic raft covers an x position.
 * Speed must be non-zero and must divide the loop so the period is `loop / |speed|`.
 */
export function raftCoverRun(length: number, speed: number, loop: number): number {
  const abs = Math.abs(speed);
  if (abs === 0 || loop % abs !== 0 || length <= 0) return 0;
  // A point is covered while the rear sweeps an interval of `length`.
  // The number of integer ticks whose [τ, τ+1) meets that cover is at least floor(length / abs).
  return Math.floor(length / abs);
}

export function currentCrossable(length: number, speed: number, loop: number): boolean {
  return raftCoverRun(length, speed, loop) >= HOP_TICKS;
}

export function railPhaseAt(period: number, warn: number, occupy: number, phase: number, tick: number): 'warn' | 'occupy' | 'clear' {
  const tau = mod(tick + phase, period);
  if (tau < warn) return 'warn';
  if (tau < warn + occupy) return 'occupy';
  return 'clear';
}
