import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BODY_HALF, CELL } from '../src/core/constants.ts';
import { columnCenter } from '../src/core/grid.ts';
import { enqueue } from '../src/sim/control.ts';
import { makeState } from '../src/sim/state.ts';
import { step, stepUntil } from '../src/sim/step.ts';
import { demoState, runDemoScript } from '../src/world/demo.ts';

describe('tiny open strip', () => {
  it('crosses a road, a rail and a raft and counts both bearings', () => {
    const state = demoState('collect');
    runDemoScript(state);
    assert.equal(state.player.alive, true);
    assert.equal(state.player.bestRow, 6);
    assert.equal(state.player.bearings, 2);
    assert.deepEqual(
      state.pickups.map((pickup) => pickup.id),
      [1, 2],
    );
    assert.equal(state.pickups[0]?.via, 'carrier');
    assert.equal(state.pickups[1]?.via, 'ground');
    assert.equal(state.hops.length, 6);
  });

  it('dies to the hauler when it waits on the road', () => {
    const state = demoState('collect');
    assert.equal(enqueue(state, { kind: 'hop', dir: 'n' }).accepted, true);
    while (state.player.alive && state.tick < 80) step(state);
    assert.equal(state.player.alive, false);
    assert.equal(state.player.death, 'hauler');
    assert.equal(state.player.deathOther, 7);
    assert.ok((state.player.deathTick ?? 0) > 16);
    assert.ok((state.player.deathTick ?? 99) < 40);
  });

  it('treats an avoidable raft bearing as lethal in avoidance mode', () => {
    const state = demoState('avoid');
    runDemoScript(state);
    assert.equal(state.player.alive, false);
    assert.equal(state.player.death, 'bearing');
    assert.equal(state.player.deathOther, 1);
    assert.equal(state.pickups.length, 0);
  });
});

describe('contacts and alignment', () => {
  it('does not count a half-open touch as a hit', () => {
    const center = columnCenter(6);
    const state = makeState({
      seed: '2',
      lanes: [
        { kind: 'verge', row: 0 },
        {
          kind: 'road',
          row: 1,
          pairId: null,
          vehicles: [
            {
              id: 4,
              length: 1000,
              offset: center - BODY_HALF - 1000,
              speed: 0,
              loop: 100000,
              mark: 0,
            },
          ],
        },
      ],
    });
    enqueue(state, { kind: 'hop', dir: 'n' });
    stepUntil(state, 30);
    assert.equal(state.player.alive, true);
    assert.equal(state.player.x, center);
  });

  it('kills a one-milli overlap against a stationary hauler', () => {
    const center = columnCenter(6);
    const state = makeState({
      seed: '3',
      lanes: [
        { kind: 'verge', row: 0 },
        {
          kind: 'road',
          row: 1,
          pairId: null,
          vehicles: [
            {
              id: 5,
              length: 1000,
              offset: center - BODY_HALF - 1000 + 1,
              speed: 0,
              loop: 100000,
              mark: 0,
            },
          ],
        },
      ],
    });
    enqueue(state, { kind: 'hop', dir: 'n' });
    while (state.player.alive && state.tick < 40) step(state);
    assert.equal(state.player.death, 'hauler');
  });

  it('kills a hauler that jumps over the player between endpoints', () => {
    const state = makeState({
      seed: '4',
      lanes: [
        {
          kind: 'road',
          row: 0,
          pairId: null,
          vehicles: [{ id: 9, length: 400, offset: 1000, speed: 8000, loop: 200000, mark: 0 }],
        },
      ],
      row: 0,
    });
    step(state);
    assert.equal(state.player.death, 'hauler');
    assert.equal(state.player.deathTick, 0);
  });

  it('kills a hop onto an occupied rail and ignores the warning phase', () => {
    const blocked = makeState({
      seed: '5',
      lanes: [
        { kind: 'verge', row: 0 },
        { kind: 'rail', row: 1, period: 30, warn: 0, occupy: 30, phase: 0 },
      ],
    });
    enqueue(blocked, { kind: 'hop', dir: 'n' });
    while (blocked.player.alive && blocked.tick < 20) step(blocked);
    assert.equal(blocked.player.death, 'consist');

    const warned = makeState({
      seed: '6',
      lanes: [
        { kind: 'verge', row: 0 },
        { kind: 'rail', row: 1, period: 40, warn: 40, occupy: 0, phase: 0 },
        { kind: 'verge', row: 2 },
      ],
    });
    enqueue(warned, { kind: 'hop', dir: 'n' });
    stepUntil(warned, 8);
    assert.equal(warned.player.alive, true);
    assert.equal(warned.player.bestRow, 1);
  });

  it('drowns a landing that misses every raft', () => {
    const state = makeState({
      seed: '7',
      lanes: [
        { kind: 'verge', row: 0 },
        {
          kind: 'current',
          row: 1,
          rafts: [{ id: 1, length: 800, offset: 0, speed: 80, loop: 40000 }],
        },
      ],
    });
    enqueue(state, { kind: 'hop', dir: 'n' });
    while (state.player.alive && state.tick < 20) step(state);
    assert.equal(state.player.death, 'current');
  });

  it('shears a rider that is carried off the strip', () => {
    const state = makeState({
      seed: '8',
      lanes: [
        {
          kind: 'current',
          row: 0,
          rafts: [{ id: 2, length: 3000, offset: 11000, speed: 400, loop: 80000 }],
        },
      ],
      col: 0,
    });
    state.player.x = 12000;
    state.player.sx = 12000;
    state.player.tx = 12000;
    state.player.ride = { kind: 'raft', id: 2, speed: 400, anchor: 1000, row: 0 };
    stepUntil(state, 3);
    assert.equal(state.player.death, 'shear');
    assert.equal(state.player.deathTick, 2);
  });

  it('keeps an idle verge stride on the column center', () => {
    const state = demoState();
    stepUntil(state, 5);
    assert.equal(state.player.x, columnCenter(6));
    assert.equal(state.player.y % CELL, 500);
    assert.equal(state.player.hopping, false);
  });

  it('drops a second action as stale and still plays the first', () => {
    const state = demoState();
    assert.equal(enqueue(state, { kind: 'hop', dir: 'n' }).accepted, true);
    const extra = enqueue(state, { kind: 'hop', dir: 'n' });
    assert.equal(extra.accepted, false);
    assert.equal(extra.reason, 'stale');
    assert.equal(state.counters.stales, 1);
    stepUntil(state, 8);
    assert.equal(state.player.bestRow, 1);
    assert.equal(state.hops.length, 1);
  });

  it('rejects a hop off the south edge without consuming the buffer', () => {
    const state = demoState();
    const result = enqueue(state, { kind: 'hop', dir: 's' });
    assert.equal(result.accepted, false);
    assert.equal(result.reason, 'illegal');
    assert.equal(state.queue.length, 0);
  });
});
