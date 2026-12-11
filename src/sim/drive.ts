import type { Observation } from './observe.ts';
import { observe } from './observe.ts';
import { enqueue } from './control.ts';
import type { SimState } from '../model/types.ts';
import { step } from './step.ts';
import { ensureAhead, pruneWorld } from '../world/generate.ts';

export interface PolicyDecision {
  readonly action: { kind: 'wait' } | { kind: 'hop'; dir: 'n' | 'e' | 's' | 'w' };
}

export function drive(state: SimState, decide: (obs: Observation) => PolicyDecision, ticks: number): void {
  const limit = state.tick + ticks;
  while (state.player.alive && state.tick < limit) {
    ensureAhead(state);
    pruneWorld(state);
    if (!state.player.hopping && state.queue.length === 0) {
      const decision = decide(observe(state));
      const queued = enqueue(state, decision.action);
      if (!queued.accepted) enqueue(state, { kind: 'wait' });
    }
    step(state);
  }
}
