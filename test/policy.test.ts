import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decideGreedy } from '../src/plan/greedy.ts';
import { drive } from '../src/sim/drive.ts';
import { makeState } from '../src/sim/state.ts';
import { stepUntil } from '../src/sim/step.ts';
import { observe } from '../src/sim/observe.ts';
import { runHeldOut } from '../src/campaign/run.ts';
import { createRun } from '../src/world/generate.ts';
import { demoState } from '../src/world/demo.ts';

describe('greedy policy', () => {
  it('crosses the scripted demonstration from the same movement queue', () => {
    const state = demoState('collect');
    drive(state, decideGreedy, 160);
    assert.equal(state.player.alive, true);
    assert.ok(state.player.bestRow >= 6);
    assert.ok(state.player.bearings >= 1);
  });

  it('refuses to step into an unrevealed row and dies to the margin', () => {
    const state = createRun(9n, 'meridian', 'collect', 0);
    const seen = observe(state);
    assert.ok(seen.lanes.every((lane) => lane.row <= 0));
    drive(state, decideGreedy, 400);
    assert.equal(state.player.bestRow, 0);
    assert.equal(state.player.death, 'margin');
  });

  it('survives generated plates in both pickup modes', () => {
    let collected = 0;
    let avoidBearings = 0;
    for (let seed = 1n; seed <= 8n; seed += 1n) {
      const collect = createRun(seed, 'meridian', 'collect', 2);
      drive(collect, decideGreedy, 400);
      assert.equal(collect.player.alive, true, `collect seed ${seed} died ${collect.player.death}`);
      assert.ok(collect.player.bestRow >= 12, `collect seed ${seed} row ${collect.player.bestRow}`);
      collected += collect.player.bearings;
      const avoid = createRun(seed, 'foundry', 'avoid', 2);
      avoidBearings += avoid.bearings.length;
      drive(avoid, decideGreedy, 400);
      assert.equal(avoid.player.alive, true, `avoid seed ${seed} died ${avoid.player.death}`);
      assert.equal(avoid.player.bearings, 0);
    }
    assert.ok(collected > 0);
    assert.ok(avoidBearings > 0);
  });

  it('survives a held-out sample of fresh seeds', () => {
    const summary = runHeldOut({
      count: 25,
      ticks: 240,
      startSeed: 50000n,
      biome: 'meridian',
      mode: 'collect',
      horizon: 6,
    });
    assert.equal(summary.survived, summary.sequences);
    assert.ok(summary.reached >= 20);
  });

  it('stays near the center column on a long collect run', () => {
    const state = createRun(4n, 'meridian', 'collect', 6);
    drive(state, decideGreedy, 80000);
    assert.equal(state.player.alive, true, state.player.death ?? '');
    assert.ok(state.player.bestRow > 40);
    const column = Math.round((state.player.x - 500) / 1000);
    assert.ok(column >= 3 && column <= 9, `column ${column}`);
  });
});

describe('biome rules', () => {
  it('advances flood margin sooner than the meridian margin', () => {
    const flood = makeState({ seed: 'f', biome: 'flood', lanes: [{ kind: 'verge', row: 0 }] });
    const calm = makeState({ seed: 'm', biome: 'meridian', lanes: [{ kind: 'verge', row: 0 }] });
    stepUntil(flood, 400);
    stepUntil(calm, 400);
    assert.equal(flood.player.death, 'margin');
    assert.equal(calm.player.death, 'margin');
    assert.ok((flood.player.deathTick ?? 0) < (calm.player.deathTick ?? 0));
  });

  it('caps the night reveal and drifts an unoccupied shuttle lane', () => {
    const night = makeState({ seed: 'n', biome: 'night', horizon: 8, lanes: [{ kind: 'verge', row: 0 }] });
    assert.equal(night.horizon, 4);
    const shuttle = makeState({
      seed: 's',
      lanes: [{ kind: 'shuttle', row: 0, drift: 80, rafts: [] }],
      col: 6,
    });
    const start = shuttle.player.x;
    stepUntil(shuttle, 5);
    assert.equal(shuttle.player.x, start + 400);
    assert.equal(shuttle.player.alive, true);
  });
});
