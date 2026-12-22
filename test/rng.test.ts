import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextRange, rngFromSeed } from '../src/rng/splitmix.ts';

test('invalid range bounds cannot consume randomness or produce noninteger values', () => {
  const rng = rngFromSeed(42n);
  const initial = rng.state;
  for (const [lo, hi] of [[0.5, 2.5], [NaN, 2], [0, Infinity], [2, 1], [Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 1], [-Number.MAX_SAFE_INTEGER - 1, -Number.MAX_SAFE_INTEGER - 1]]) {
    assert.throws(() => nextRange(rng, lo!, hi!), /range|bound/);
    assert.equal(rng.state, initial);
  }
});
test('safe integer bounds are inclusive', () => {
  const rng = rngFromSeed(42n);
  assert.equal(nextRange(rng, -3, -3), -3);
  for (let i = 0; i < 50; i++) {
    const n = nextRange(rng, -4, 4);
    assert.ok(Number.isSafeInteger(n) && n >= -4 && n <= 4);
  }
});
