import { columnCenter } from '../core/grid.ts';
import type { Bearing, Lane, SimState } from '../model/types.ts';
import { enqueue } from '../sim/control.ts';
import { makeState } from '../sim/state.ts';
import { step } from '../sim/step.ts';

/**
 * Hand-timed strip used by the integrated demonstration.
 * Row 1 is a road whose hauler reaches the start column after tick 24.
 * Row 3 is a rail whose occupy window opens at tick 36.
 * Row 5 is a current with one raft covering the start column at tick 40.
 * A bearing rides that raft, and another sits on the far verge.
 * Immediate north hops at ticks 0, 8, 16, 24, 32 and 40 clear all three.
 */
export function demoLanes(): { lanes: Lane[]; bearings: Bearing[] } {
  const lanes: Lane[] = [
    { kind: 'verge', row: 0 },
    {
      kind: 'road',
      row: 1,
      pairId: null,
      vehicles: [{ id: 7, length: 2048, offset: -2048, speed: 256, loop: 32768, mark: 1 }],
    },
    { kind: 'verge', row: 2 },
    { kind: 'rail', row: 3, period: 48, warn: 8, occupy: 8, phase: 20 },
    { kind: 'verge', row: 4 },
    {
      kind: 'current',
      row: 5,
      rafts: [{ id: 3, length: 2800, offset: 2000, speed: 80, loop: 32000 }],
    },
    { kind: 'verge', row: 6 },
  ];
  const bearings: Bearing[] = [
    { id: 1, row: 5, pin: { kind: 'raft', raftId: 3, anchor: 1300, row: 5 } },
    { id: 2, row: 6, pin: { kind: 'static', x: columnCenter(6) } },
  ];
  return { lanes, bearings };
}

export function demoState(mode: 'collect' | 'avoid' = 'collect'): SimState {
  const built = demoLanes();
  return makeState({
    seed: '1',
    biome: 'meridian',
    mode,
    horizon: 8,
    lanes: built.lanes,
    bearings: built.bearings,
    certified: true,
  });
}

const DEMO_HOPS = [0, 8, 16, 24, 32, 40];

/** Issues the demonstration hops through the shared movement API. */
export function runDemoScript(state: SimState, limit = 120): SimState {
  const marks = new Set(DEMO_HOPS);
  while (state.player.alive && state.player.bestRow < 6 && state.tick < limit) {
    if (marks.has(state.tick) && !state.player.hopping && state.queue.length === 0) {
      const queued = enqueue(state, { kind: 'hop', dir: 'n' });
      if (!queued.accepted) break;
    }
    step(state);
  }
  return state;
}
