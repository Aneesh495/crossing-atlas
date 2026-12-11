import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sweptHit, type Motion } from '../src/geom/sweep.ts';
import { auditTrace } from '../src/oracle/audit.ts';
import { oracleHit } from '../src/oracle/overlap.ts';
import { nextInt, rngFromSeed } from '../src/rng/splitmix.ts';
import { enqueue } from '../src/sim/control.ts';
import { step } from '../src/sim/step.ts';
import { demoState, runDemoScript } from '../src/world/demo.ts';

function motion(rng: ReturnType<typeof rngFromSeed>): Motion {
  const x0 = nextInt(rng, 80) - 10;
  const y0 = nextInt(rng, 80) - 10;
  return {
    x0,
    y0,
    x1: x0 + nextInt(rng, 50) - 10,
    y1: y0 + nextInt(rng, 40) - 10,
    w: 1 + nextInt(rng, 30),
    h: 1 + nextInt(rng, 30),
  };
}

describe('independent oracle', () => {
  it('agrees with the simulator sweep on random motions and the tunnel fixture', () => {
    const rng = rngFromSeed(11n);
    for (let i = 0; i < 300; i += 1) {
      const a = motion(rng);
      const b = motion(rng);
      assert.equal(oracleHit(a, b), sweptHit(a, b), `sample ${i}`);
    }
    const player = { x0: 40, y0: 0, x1: 40, y1: 0, w: 10, h: 10 };
    const hauler = { x0: 0, y0: 0, x1: 100, y1: 0, w: 10, h: 10 };
    assert.equal(oracleHit(player, hauler), true);
    assert.equal(oracleHit(player, { x0: 0, y0: 0, x1: 0, y1: 0, w: 10, h: 10 }), false);
  });

  it('accepts the demonstration trace and the known hauler death', () => {
    const demo = demoState('collect');
    demo.trace = [];
    runDemoScript(demo);
    const clean = auditTrace(demo.lanes, demo.bearings, demo.trace ?? [], {
      death: null,
      deathTick: null,
      pickups: demo.player.bearings,
    });
    assert.deepEqual(clean, []);

    const waiting = demoState('collect');
    waiting.trace = [];
    enqueue(waiting, { kind: 'hop', dir: 'n' });
    while (waiting.player.alive && waiting.tick < 80) step(waiting);
    const death = auditTrace(waiting.lanes, waiting.bearings, waiting.trace ?? [], {
      death: waiting.player.death,
      deathTick: waiting.player.deathTick,
      pickups: waiting.player.bearings,
    });
    assert.deepEqual(death, []);
    const hidden = auditTrace(waiting.lanes, waiting.bearings, waiting.trace ?? [], {
      death: null,
      deathTick: null,
      pickups: 0,
    });
    assert.ok(hidden.some((failure) => failure.code === 'missed-hit'));
  });
});
