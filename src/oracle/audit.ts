import { BEARING_HALF, BEARING_SIZE, BOARD, BODY, BODY_HALF, CELL, LANE_INSET } from '../core/constants.ts';
import { columnCenter, rowCenter } from '../core/grid.ts';
import { mod } from '../core/int.ts';
import type { Bearing, DeathReason, Lane, TraceFrame } from '../model/types.ts';
import { oracleHit } from './overlap.ts';

export interface AuditClaim {
  readonly death: DeathReason | null;
  readonly deathTick: number | null;
  readonly pickups: number;
}

export interface AuditFailure {
  readonly code: 'early-hit' | 'missed-hit' | 'alignment' | 'pickup' | 'shear';
  readonly tick: number;
  readonly detail: string;
}

interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
}

function playerBox(frame: TraceFrame): Box {
  return {
    x0: frame.x0 - BODY_HALF,
    y0: frame.y0 - BODY_HALF,
    x1: frame.x1 - BODY_HALF,
    y1: frame.y1 - BODY_HALF,
    w: BODY,
    h: BODY,
  };
}

function copies(offset: number, speed: number, loop: number, length: number, tick: number, xLo: number, xHi: number): number[] {
  const base = offset + speed * tick;
  const k0 = Math.floor((xLo - length - base) / loop) - 1;
  const k1 = Math.ceil((xHi - base) / loop) + 1;
  const out: number[] = [];
  for (let k = k0; k <= k1; k += 1) out.push(k);
  return out;
}

function trafficHit(lanes: readonly Lane[], frame: TraceFrame): 'hauler' | 'consist' | null {
  const body = playerBox(frame);
  const xLo = Math.min(body.x0, body.x1);
  const xHi = Math.max(body.x0, body.x1) + body.w;
  let found: 'hauler' | 'consist' | null = null;
  for (const lane of lanes) {
    if (lane.kind === 'road') {
      for (const vehicle of lane.vehicles) {
        const y = lane.row * CELL + LANE_INSET;
        const height = CELL - 2 * LANE_INSET;
        for (const k of copies(vehicle.offset, vehicle.speed, vehicle.loop, vehicle.length, frame.tick, xLo, xHi)) {
          const rear = vehicle.offset + vehicle.speed * frame.tick + k * vehicle.loop;
          const motion = { x0: rear, y0: y, x1: rear + vehicle.speed, y1: y, w: vehicle.length, h: height };
          if (oracleHit(body, motion)) found = 'hauler';
        }
      }
    } else if (lane.kind === 'rail') {
      const tau = mod(frame.tick + lane.phase, lane.period);
      const occupy = tau >= lane.warn && tau < lane.warn + lane.occupy;
      if (!occupy) continue;
      const train = {
        x0: -CELL,
        y0: lane.row * CELL,
        x1: -CELL,
        y1: lane.row * CELL,
        w: BOARD + 2 * CELL,
        h: CELL,
      };
      if (oracleHit(body, train)) found = 'consist';
    }
  }
  return found;
}

function bearingHit(bearings: readonly Bearing[], lanes: readonly Lane[], frame: TraceFrame): boolean {
  const body = playerBox(frame);
  for (const bearing of bearings) {
    const y = rowCenter(bearing.row) - BEARING_HALF;
    const pin = bearing.pin;
    if (pin.kind === 'static') {
      const x = pin.x - BEARING_HALF;
      const motion = { x0: x, y0: y, x1: x, y1: y, w: BEARING_SIZE, h: BEARING_SIZE };
      if (oracleHit(body, motion)) return true;
      continue;
    }
    const lane = lanes.find((item) => item.row === bearing.row && (item.kind === 'current' || item.kind === 'shuttle'));
    if (!lane || (lane.kind !== 'current' && lane.kind !== 'shuttle')) continue;
    const raftId = pin.raftId;
    const anchor = pin.anchor;
    const raft = lane.rafts.find((item) => item.id === raftId);
    if (!raft) continue;
    for (const k of copies(raft.offset, raft.speed, raft.loop, raft.length, frame.tick, body.x0 - 500, body.x1 + BODY)) {
      const center = raft.offset + raft.speed * frame.tick + k * raft.loop + anchor;
      const x = center - BEARING_HALF;
      const motion = { x0: x, y0: y, x1: x + raft.speed, y1: y, w: BEARING_SIZE, h: BEARING_SIZE };
      if (oracleHit(body, motion)) return true;
    }
  }
  return false;
}

function aligned(x: number): boolean {
  return x >= 0 && (x - columnCenter(0)) % CELL === 0;
}

/**
 * Replay a recorded timeline with the independent overlap test.
 * `lanes` and `bearings` are the world the frames were produced from.
 */
export function auditTrace(
  lanes: readonly Lane[],
  bearings: readonly Bearing[],
  frames: readonly TraceFrame[],
  claim: AuditClaim,
): AuditFailure[] {
  const failures: AuditFailure[] = [];
  let firstHit: number | null = null;
  let pickupFrames = 0;
  let previousPickups = 0;
  for (const frame of frames) {
    const hit = trafficHit(lanes, frame);
    if (hit && firstHit === null) firstHit = frame.tick;
    if (hit && claim.deathTick !== null && frame.tick < claim.deathTick && (claim.death === 'hauler' || claim.death === 'consist')) {
      failures.push({ code: 'early-hit', tick: frame.tick, detail: `${hit} before claimed death` });
    }
    if (!frame.hopping && frame.rideId === null && frame.death === null) {
      const row = Math.floor(frame.y1 / CELL);
      const lane = lanes.find((item) => item.row === row);
      if (lane?.kind === 'verge' && !aligned(frame.x1)) {
        failures.push({ code: 'alignment', tick: frame.tick, detail: `verge x ${frame.x1}` });
      }
    }
    if (frame.x1 < 0 || frame.x1 >= BOARD) {
      if (claim.death !== 'shear') failures.push({ code: 'shear', tick: frame.tick, detail: 'center left the strip' });
    }
    if (frame.pickups > previousPickups) {
      pickupFrames += 1;
      if (!bearingHit(bearings, lanes, frame)) {
        failures.push({ code: 'pickup', tick: frame.tick, detail: 'pickup without an overlap' });
      }
    }
    previousPickups = frame.pickups;
  }
  if ((claim.death === 'hauler' || claim.death === 'consist') && firstHit !== claim.deathTick) {
    failures.push({
      code: 'missed-hit',
      tick: claim.deathTick ?? -1,
      detail: `oracle hit ${firstHit} claim ${claim.deathTick}`,
    });
  }
  if (claim.death === null && firstHit !== null) {
    failures.push({ code: 'missed-hit', tick: firstHit, detail: 'claim omits a swept hit' });
  }
  if (claim.pickups > 0 && pickupFrames === 0) {
    failures.push({ code: 'pickup', tick: -1, detail: 'claim counts pickups the trace never gained' });
  }
  return failures;
}
