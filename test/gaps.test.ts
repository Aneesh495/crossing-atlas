import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BODY, BODY_HALF, CELL, LANE_INSET } from '../src/core/constants.ts';
import { columnCenter } from '../src/core/grid.ts';
import { overlapTickSpans } from '../src/geom/forbid.ts';
import { sweptHit } from '../src/geom/sweep.ts';
import { playerMotion } from '../src/sim/bodies.ts';
import { kSpan, vehicleMotion } from '../src/sim/traffic.ts';
import { roadSafeRun } from '../src/world/gaps.ts';
import type { Vehicle } from '../src/model/types.ts';

function predicted(vehicle: Vehicle, col: number, tick: number): boolean {
  const left = columnCenter(col) - BODY_HALF;
  const right = left + BODY;
  const [k0, k1] = kSpan(vehicle.offset, vehicle.speed, vehicle.loop, tick, left, right, vehicle.length);
  const spans = [];
  for (let k = k0 - 1; k <= k1 + 1; k += 1) {
    spans.push(...overlapTickSpans(vehicle.offset + k * vehicle.loop, vehicle.speed, vehicle.length, left, right, tick, tick + 1));
  }
  return spans.length > 0;
}

function simulated(vehicle: Vehicle, col: number, row: number, tick: number): boolean {
  const x = columnCenter(col);
  const y = row * CELL + CELL / 2;
  const body = playerMotion(x, y, x, y);
  const left = x - BODY_HALF;
  const right = x + BODY_HALF;
  const [k0, k1] = kSpan(vehicle.offset, vehicle.speed, vehicle.loop, tick, left, right, vehicle.length);
  for (let k = k0 - 1; k <= k1 + 1; k += 1) {
    const motion = vehicleMotion(vehicle, row, tick, k);
    if (sweptHit(body, motion)) return true;
  }
  return false;
}

describe('interval occupancy', () => {
  it('matches swept hits for idle bodies, including a tunneling hauler', () => {
    const vehicles: Vehicle[] = [
      { id: 1, length: 2048, offset: 0, speed: 256, loop: 32768, mark: 0 },
      { id: 2, length: 400, offset: 1000, speed: 8000, loop: 200000, mark: 0 },
      { id: 3, length: 1000, offset: columnCenter(6) - BODY_HALF - 1000, speed: 0, loop: 100000, mark: 0 },
      { id: 4, length: 1800, offset: 4000, speed: -192, loop: 24576, mark: 0 },
    ];
    for (const vehicle of vehicles) {
      for (let tick = 0; tick < 48; tick += 1) {
        assert.equal(predicted(vehicle, 6, tick), simulated(vehicle, 6, 1, tick), `${vehicle.id} @ ${tick}`);
      }
    }
    void LANE_INSET;
  });

  it('finds a hop-length gap on a slow road', () => {
    const vehicle: Vehicle = { id: 1, length: 2048, offset: 0, speed: 128, loop: 32768, mark: 0 };
    assert.ok(roadSafeRun([vehicle], 6, 32768 / 128) >= 8);
  });
});
