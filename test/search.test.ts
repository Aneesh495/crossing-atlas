import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MinHeap } from '../src/plan/heap.ts';
import { decideSearch } from '../src/plan/search.ts';
import { drive } from '../src/sim/drive.ts';
import { createRun } from '../src/world/generate.ts';
import { demoState } from '../src/world/demo.ts';

describe('time-expanded search', () => {
  it('pops the heap in order', () => {
    const heap = new MinHeap<number>((a, b) => a < b);
    for (const value of [4, 1, 7, 1, 3]) heap.push(value);
    const out: number[] = [];
    while (heap.size > 0) {
      const next = heap.pop();
      if (next !== undefined) out.push(next);
    }
    assert.deepEqual(out, [1, 1, 3, 4, 7]);
  });

  it('temporal, interval, and risk policies clear the demonstration and generated plates', () => {
    for (const policy of ['temporal', 'sipp', 'risk'] as const) {
      const demo = demoState('collect');
      drive(demo, (obs) => decideSearch(obs, policy), 120);
      assert.equal(demo.player.alive, true, `${policy} demo ${demo.player.death}`);
      assert.ok(demo.player.bestRow >= 6, `${policy} row ${demo.player.bestRow}`);
      const generated = createRun(3n, 'meridian', 'avoid', 4);
      drive(generated, (obs) => decideSearch(obs, policy), 160);
      assert.equal(generated.player.alive, true, `${policy} generated ${generated.player.death}`);
      assert.equal(generated.player.bearings, 0);
      assert.ok(generated.player.bestRow >= 8);
    }
  });
});
