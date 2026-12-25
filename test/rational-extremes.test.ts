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

test('rounds binary64 ties exactly at normal/subnormal and overflow boundaries', () => {
  const base=1n<<2000n;
  const half=1n<<1075n;
  assert.equal(ratToNumber(rat(base,base*half)),0);
  assert.equal(ratToNumber(rat(base+1n,base*half)),Number.MIN_VALUE);
  assert.equal(ratToNumber(rat(base-1n,base*half)),0);
  assert.ok(Object.is(ratToNumber(rat(-base,base*half)),-0));
  const oneHalfDen=1n<<53n;
  assert.equal(ratToNumber(rat(oneHalfDen+1n,oneHalfDen)),1);
  assert.equal(ratToNumber(rat((oneHalfDen+1n)*base+1n,oneHalfDen*base)),1+2**-52);
  const overflow=(1n<<1024n)-(1n<<970n);
  assert.equal(ratToNumber(rat(overflow,1n)),Infinity);
  assert.equal(ratToNumber(rat(overflow-1n,1n)),Number.MAX_VALUE);
  const boundary=(1n<<53n)-1n;
  assert.equal(ratToNumber(rat(boundary,1n<<1075n)),2**-1022);
});

import { gcdNum, mod } from '../src/core/int.ts';

test('integer gcd rejects fractional operands and normalizes signed inputs', () => {
  assert.throws(() => gcdNum(1.5, .5));
  assert.throws(() => gcdNum(4, 1.5));
  assert.equal(gcdNum(-42, 30), 6);
  assert.equal(gcdNum(0, -7), 7);
  assert.equal(gcdNum(Number.MAX_SAFE_INTEGER, 1), 1);
  assert.equal(gcdNum(-0, 0), 0);
});

test('mod returns canonical nonnegative zero for negative multiples', () => {
  assert.equal(mod(-8, 4), 0);
  assert.equal(mod(-0, 4), 0);
  assert.equal(mod(-9, 4), 3);
});
