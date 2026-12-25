import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rat, ratToNumber } from '../src/core/rational.ts';

test('converts ratios whose BigInt operands separately exceed binary64', () => {
  const n = 2n ** 2000n;
  assert.equal(ratToNumber(rat(n + 1n, 2n * n + 1n)), .5);
  assert.equal(ratToNumber(rat(-n - 1n, 2n * n + 1n)), -.5);
  assert.equal(ratToNumber(rat(n + 1n, 2n ** 3022n + 1n)), 2 ** -1022);
  assert.equal(ratToNumber(rat(2n ** 3022n + 1n, n + 1n)), 2 ** 1022);
  assert.equal(ratToNumber(rat(2n ** 4000n + 1n, n + 1n)), Infinity);
  assert.equal(ratToNumber(rat(n + 1n, 2n ** 4000n + 1n)), 0);
  assert.equal(ratToNumber(rat(1n, 3n)), 1 / 3);
});
