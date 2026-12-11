import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sweptHit, sweptSeparated } from '../src/geom/sweep.ts';
import type { Motion } from '../src/geom/sweep.ts';

function box(x0: number, y0: number, w: number, h: number, x1 = x0, y1 = y0): Motion {
  return { x0, y0, x1, y1, w, h };
}

describe('swept overlap', () => {
  it('treats a shared area as a hit and a shared edge as a miss', () => {
    assert.equal(sweptHit(box(0, 0, 10, 10), box(5, 0, 10, 10)), true);
    assert.equal(sweptHit(box(0, 0, 10, 10), box(10, 0, 10, 10)), false);
    assert.equal(sweptHit(box(0, 0, 10, 10), box(0, 10, 10, 10)), false);
  });

  it('catches a body that tunnels between the tick endpoints', () => {
    const player = box(40, 0, 10, 10);
    const hauler = box(0, 0, 10, 10, 100, 0);
    assert.equal(sweptHit(player, hauler), true);
    assert.equal(sweptSeparated(player, hauler), false);
  });

  it('misses a jump that stays clear of the body', () => {
    const player = box(200, 0, 10, 10);
    const hauler = box(0, 0, 10, 10, 100, 0);
    assert.equal(sweptHit(player, hauler), false);
  });

  it('misses when the axes overlap at different times', () => {
    // The hauler crosses x = 40 near the start of the tick, while the player
    // is still far above it and only arrives in y at the end.
    const player = box(40, 100, 10, 10, 40, 0);
    const hauler = box(0, 0, 10, 10, 80, 0);
    assert.equal(sweptHit(player, hauler), false);
  });

  it('does not report overlap that begins at the next integer tick', () => {
    // Rear moves from 10 to 20. The player occupies [30, 40). The hauler
    // reaches that interval only after t = 1, so this tick is clear.
    const player = box(30, 0, 10, 10);
    const hauler = box(10, 0, 10, 10, 20, 0);
    assert.equal(sweptHit(player, hauler), false);
  });

  it('rejects separated bounds only when the swept boxes are apart', () => {
    const a = box(0, 0, 8, 8, 4, 0);
    const b = box(30, 0, 8, 8, 34, 0);
    assert.equal(sweptSeparated(a, b), true);
    assert.equal(sweptHit(a, b), false);
  });
});
