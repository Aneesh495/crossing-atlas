import { BOARD, HOP_TICKS, MAX_TICK, REAR_GAP } from '../core/constants.ts';
import { AtlasError } from '../core/error.ts';
import { centerRow } from '../core/grid.ts';
import { overlapEarlier, sweptHit, sweptOverlap, sweptSeparated } from '../geom/sweep.ts';
import type { DeathReason, SimState } from '../model/types.ts';
import { bearingMotions, playerMotion } from './bodies.ts';
import { targetFor } from './control.ts';
import { kSpan, laneOn, padUnder, railPhase, rowsOverlapping, trainMotion, vehicleMotion, findRide } from './traffic.ts';

function kill(state: SimState, reason: DeathReason, tick: number, other: number | null): void {
  const player = state.player;
  if (!player.alive) return;
  player.alive = false;
  player.death = reason;
  player.deathTick = tick;
  player.deathOther = other;
  player.ride = null;
  player.hopping = false;
}

function applyPressure(state: SimState): void {
  const player = state.player;
  const limit = state.pressureLimit;
  while (player.idleTicks >= limit) {
    player.idleTicks -= limit;
    player.margin += 1;
  }
}

function updateMargin(state: SimState, landed: boolean): void {
  const player = state.player;
  if (player.hopping) return;
  const row = centerRow(player.y);
  if (landed) {
    if (row > player.bestRow) {
      player.bestRow = row;
      player.idleTicks = 0;
      if (player.margin < player.bestRow - REAR_GAP) player.margin = player.bestRow - REAR_GAP;
    } else {
      player.idleTicks += HOP_TICKS;
    }
  } else {
    player.idleTicks += 1;
  }
  applyPressure(state);
  if (row - player.margin <= 2 && row > player.margin) {
    if (!player.leadLatched) {
      player.leadLatched = true;
      countersLead(state);
    }
  } else if (row - player.margin > 2) {
    player.leadLatched = false;
  }
  if (row <= player.margin) kill(state, 'margin', state.tick, null);
}

function countersLead(state: SimState): void {
  state.counters.leadWarnings += 1;
}

function resolveControl(state: SimState, tick: number): void {
  const player = state.player;
  const action = state.queue.shift();
  if (!action || action.kind === 'wait') {
    state.counters.waits += 1;
    return;
  }
  const aim = targetFor(state, action.dir);
  if (!aim) {
    state.stales.push({ tick, dir: action.dir, cause: 'resolved' });
    state.counters.stales += 1;
    state.counters.waits += 1;
    return;
  }
  player.hopping = true;
  player.sx = player.x;
  player.sy = player.y;
  player.tx = aim.x;
  player.ty = aim.y;
  player.hopAge = 0;
  player.ride = null;
  state.counters.hops += 1;
  if (state.recordHops) state.hops.push({ tick, dir: action.dir });
}

interface Hazard {
  readonly reason: 'hauler' | 'consist';
  readonly id: number;
}

function trafficHazard(state: SimState, x0: number, y0: number, x1: number, y1: number, tick: number): Hazard | null {
  const body = playerMotion(x0, y0, x1, y1);
  const rows = rowsOverlapping(y0, y1, 320 + 1000);
  let best: { hazard: Hazard; earlier: boolean } | null = null;
  let bestOverlap: ReturnType<typeof sweptOverlap> = null;
  for (const lane of state.lanes) {
    if (lane.row < rows.lo - 1 || lane.row > rows.hi + 1) continue;
    if (lane.kind === 'road') {
      const xLo = Math.min(body.x0, body.x1);
      const xHi = Math.max(body.x0, body.x1) + body.w;
      for (const vehicle of lane.vehicles) {
        const [k0, k1] = kSpan(vehicle.offset, vehicle.speed, vehicle.loop, tick, xLo, xHi, vehicle.length);
        for (let k = k0; k <= k1; k += 1) {
          const motion = vehicleMotion(vehicle, lane.row, tick, k);
          if (sweptSeparated(body, motion)) continue;
          const overlap = sweptOverlap(body, motion);
          if (!overlap) continue;
          if (!bestOverlap || overlapEarlier(overlap, bestOverlap)) {
            bestOverlap = overlap;
            best = { hazard: { reason: 'hauler', id: vehicle.id }, earlier: true };
          }
        }
      }
    } else if (lane.kind === 'rail' && railPhase(lane, tick) === 'occupy') {
      const motion = trainMotion(lane.row);
      if (sweptSeparated(body, motion)) continue;
      const overlap = sweptOverlap(body, motion);
      if (!overlap) continue;
      if (!bestOverlap || overlapEarlier(overlap, bestOverlap)) {
        bestOverlap = overlap;
        best = { hazard: { reason: 'consist', id: lane.row }, earlier: true };
      }
    }
  }
  return best ? best.hazard : null;
}

function resolveSurface(state: SimState, instant: number): void {
  const player = state.player;
  const row = centerRow(player.y);
  const lane = laneOn(state.lanes, row);
  if (!lane) {
    kill(state, 'shear', state.tick, null);
    return;
  }
  if (lane.kind === 'current') {
    const ride = findRide(lane.rafts, 'raft', row, player.x, instant);
    player.ride = ride;
    if (!ride) kill(state, 'current', state.tick, null);
    return;
  }
  if (lane.kind === 'shuttle') {
    player.ride = findRide(lane.rafts, 'shuttle', row, player.x, instant);
    return;
  }
  if (lane.kind === 'pad') {
    player.ride = null;
    if (!padUnder(lane, player.x, instant)) kill(state, 'pad', state.tick, null);
    return;
  }
  player.ride = null;
}

function resolveBearings(state: SimState, x0: number, y0: number, x1: number, y1: number, tick: number): void {
  if (!state.player.alive) return;
  const body = playerMotion(x0, y0, x1, y1);
  const xLo = Math.min(body.x0, body.x1) - 400;
  const xHi = Math.max(body.x0, body.x1) + body.w + 400;
  const pending = state.bearings.filter((bearing) => !state.taken.has(bearing.id));
  pending.sort((a, b) => a.id - b.id);
  for (const bearing of pending) {
    if (!state.player.alive) return;
    for (const sample of bearingMotions(bearing, state.lanes, tick, xLo, xHi)) {
      if (sweptSeparated(body, sample.motion)) continue;
      if (!sweptHit(body, sample.motion)) continue;
      if (state.mode === 'avoid') {
        kill(state, 'bearing', tick, bearing.id);
        return;
      }
      if (state.taken.has(bearing.id)) break;
      state.taken.add(bearing.id);
      state.player.bearings += 1;
      state.counters.pickups += 1;
      state.pickups.push({ tick, id: bearing.id, x: sample.x, y: sample.y, via: sample.via });
      break;
    }
  }
}

/**
 * Advance one tick. Control is resolved at the integer start. Motion, swept
 * contact, landing, pickups and margin pressure are applied in that order.
 * Render time between ticks never enters this function.
 */
export function step(state: SimState): void {
  if (!state.player.alive) return;
  if (state.tick >= MAX_TICK) throw new AtlasError('tick', 'tick horizon exceeded');
  const tick = state.tick;
  const player = state.player;
  const wasHopping = player.hopping;
  if (!player.hopping) resolveControl(state, tick);

  const x0 = player.x;
  const y0 = player.y;
  let x1 = x0;
  let y1 = y0;
  if (player.hopping) {
    const age1 = player.hopAge + 1;
    x1 = player.sx + Math.trunc(((player.tx - player.sx) * age1) / HOP_TICKS);
    y1 = player.sy + Math.trunc(((player.ty - player.sy) * age1) / HOP_TICKS);
  } else if (player.ride) {
    x1 = x0 + player.ride.speed;
  } else {
    const settled = laneOn(state.lanes, centerRow(y0));
    if (settled?.kind === 'shuttle') x1 = x0 + settled.drift;
  }

  const hazard = trafficHazard(state, x0, y0, x1, y1, tick);
  player.x = x1;
  player.y = y1;
  let landed = false;
  if (player.hopping) {
    player.hopAge += 1;
    if (player.hopAge >= HOP_TICKS) {
      player.hopping = false;
      landed = true;
    }
  }

  if (hazard) {
    kill(state, hazard.reason, tick, hazard.id);
  } else if (player.x < 0 || player.x >= BOARD) {
    kill(state, 'shear', tick, player.ride?.id ?? null);
  } else if (!player.hopping) {
    resolveSurface(state, tick + 1);
  }

  if (player.alive) resolveBearings(state, x0, y0, x1, y1, tick);

  if (player.alive && !player.hopping) {
    // A hop that started and finished is a landing. A settled wait is not.
    const justLanded = landed || (wasHopping && !player.hopping);
    updateMargin(state, justLanded);
  }

  if (state.trace) {
    state.trace.push({
      tick,
      x0,
      y0,
      x1: player.x,
      y1: player.y,
      hopping: player.hopping,
      death: player.death,
      pickups: state.pickups.length,
      rideId: player.ride?.id ?? null,
    });
  }
  state.tick = tick + 1;
}

export function stepUntil(state: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) step(state);
}
