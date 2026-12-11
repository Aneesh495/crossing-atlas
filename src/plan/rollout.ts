import { HOP_TICKS } from '../core/constants.ts';
import type { Action, SimState } from '../model/types.ts';
import { enqueue } from '../sim/control.ts';
import { step } from '../sim/step.ts';

/** Apply one legal action and advance until the hop settles, or one tick for a wait. */
export function applyAction(state: SimState, action: Action): boolean {
  const queued = enqueue(state, action);
  if (!queued.accepted) return false;
  const span = action.kind === 'wait' ? 1 : HOP_TICKS;
  for (let i = 0; i < span; i += 1) {
    step(state);
    if (!state.player.alive) return false;
  }
  return state.player.alive;
}
