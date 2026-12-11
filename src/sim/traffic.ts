import { BOARD, CELL, LANE_INSET } from '../core/constants.ts';
import { AtlasError } from '../core/error.ts';
import { centerRow } from '../core/grid.ts';
import { mod } from '../core/int.ts';
import type { Motion } from '../geom/sweep.ts';
import type { Bearing, Lane, Pad, PadLane, Raft, RailLane, Ride, Vehicle } from '../model/types.ts';

export function laneOn(lanes: readonly Lane[], row: number): Lane | null {
  let lo = 0;
  let hi = lanes.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const lane = lanes[mid];
    if (!lane) return null;
    if (lane.row === row) return lane;
    if (lane.row < row) lo = mid + 1;
    else hi = mid - 1;
  }
  return null;
}

export function kSpan(
  offset: number,
  speed: number,
  loop: number,
  t: number,
  xLo: number,
  xHi: number,
  length: number,
): [number, number] {
  if (loop <= 0) throw new AtlasError('loop', 'loop must be positive');
  const base = offset + speed * t;
  const lo = (xLo - length - base) / loop;
  const hi = (xHi - base) / loop;
  const k0 = Math.floor(lo) - 1;
  const k1 = Math.ceil(hi) + 1;
  if (k1 - k0 > 16) {
    throw new AtlasError('loop', `loop ${loop} is too small for the query window`);
  }
  return [k0, k1];
}

export function rearAt(body: { offset: number; speed: number; loop: number }, t: number, k: number): number {
  return body.offset + body.speed * t + k * body.loop;
}

export function vehicleMotion(vehicle: Vehicle, row: number, t: number, k: number): Motion {
  const rear0 = rearAt(vehicle, t, k);
  const y = row * CELL + LANE_INSET;
  return {
    x0: rear0,
    y0: y,
    x1: rear0 + vehicle.speed,
    y1: y,
    w: vehicle.length,
    h: CELL - 2 * LANE_INSET,
  };
}

export function trainMotion(row: number): Motion {
  return {
    x0: -CELL,
    y0: row * CELL,
    x1: -CELL,
    y1: row * CELL,
    w: BOARD + 2 * CELL,
    h: CELL,
  };
}

/** Warn, then occupy, then clear. Occupy is the only lethal phase. */
export function railPhase(lane: RailLane, t: number): 'warn' | 'occupy' | 'clear' {
  const tau = mod(t + lane.phase, lane.period);
  if (tau < lane.warn) return 'warn';
  if (tau < lane.warn + lane.occupy) return 'occupy';
  return 'clear';
}

export function padEmerged(pad: Pad, t: number): boolean {
  return mod(t + pad.phase, pad.period) < pad.emerge;
}

export function padUnder(lane: PadLane, x: number, t: number): Pad | null {
  const col = Math.floor(x / CELL);
  for (const pad of lane.pads) {
    if (pad.column === col && padEmerged(pad, t)) return pad;
  }
  return null;
}

export function findRide(
  rafts: readonly Raft[],
  kind: 'raft' | 'shuttle',
  row: number,
  x: number,
  t: number,
): Ride | null {
  let best: Ride | null = null;
  for (const raft of rafts) {
    const [k0, k1] = kSpan(raft.offset, raft.speed, raft.loop, t, x, x + 1, raft.length);
    for (let k = k0; k <= k1; k += 1) {
      const rear = rearAt(raft, t, k);
      if (rear <= x && x < rear + raft.length) {
        if (!best || raft.id < best.id) {
          best = { kind, id: raft.id, speed: raft.speed, anchor: x - rear, row };
        }
      }
    }
  }
  return best;
}

export function raftById(lanes: readonly Lane[], id: number): { raft: Raft; row: number } | null {
  for (const lane of lanes) {
    if (lane.kind !== 'current' && lane.kind !== 'shuttle') continue;
    for (const raft of lane.rafts) {
      if (raft.id === id) return { raft, row: lane.row };
    }
  }
  return null;
}

export function bearingCenter(
  bearing: Bearing,
  lanes: readonly Lane[],
  t: number,
): { x: number; y: number; via: 'ground' | 'carrier' } | null {
  const y = bearing.row * CELL + (CELL / 2);
  if (bearing.pin.kind === 'static') {
    return { x: bearing.pin.x, y, via: 'ground' };
  }
  const found = raftById(lanes, bearing.pin.raftId);
  if (!found) return null;
  // The pin rides the unwrapped copy k = 0. Repeated traffic copies share the
  // pickup id, so the first overlap with any copy collects it.
  return { x: found.raft.offset + found.raft.speed * t + bearing.pin.anchor, y, via: 'carrier' };
}

export function rowsOverlapping(y0: number, y1: number, pad: number): { lo: number; hi: number } {
  const loY = Math.min(y0, y1) - pad;
  const hiY = Math.max(y0, y1) + pad;
  return { lo: centerRow(loY), hi: centerRow(hiY - 1) };
}
