import { HOP_TICKS } from '../core/constants.ts';
import { centerRow, columnCenter } from '../core/grid.ts';
import type { Action, Mode } from '../model/types.ts';
import type { Observation } from '../sim/observe.ts';
import { stateFromObservation } from '../sim/observe.ts';
import { legalActions } from '../sim/control.ts';
import { enqueue } from '../sim/control.ts';
import { cloneState } from '../sim/state.ts';
import { step } from '../sim/step.ts';
import type { SimState } from '../model/types.ts';

export interface Decision {
  readonly policy: 'greedy' | 'temporal' | 'sipp' | 'risk';
  readonly action: Action;
  readonly score: number;
  readonly note: string;
}

function preference(action: Action): number {
  if (action.kind === 'wait') return 3;
  switch (action.dir) {
    case 'n':
      return 0;
    case 'e':
      return 1;
    case 'w':
      return 2;
    case 's':
      return 4;
    default: {
      const neverDir: never = action.dir;
      return neverDir;
    }
  }
}

function play(state: SimState, action: Action): boolean {
  const queued = enqueue(state, action);
  if (!queued.accepted) return false;
  const span = action.kind === 'wait' ? 1 : HOP_TICKS;
  for (let i = 0; i < span; i += 1) {
    step(state);
    if (!state.player.alive) return false;
  }
  return true;
}

function scoreOf(start: SimState, next: SimState, mode: Mode): number {
  const rowGain = next.player.bestRow - start.player.bestRow;
  const gained = next.player.bearings - start.player.bearings;
  const slack = next.player.bestRow - next.player.margin;
  let score = rowGain * 1000 + slack;
  if (mode === 'collect') score += gained * 80;
  else score -= gained * 500;
  score -= next.player.idleTicks;
  return score;
}

/**
 * Two-step exact rollout. The first action is kept only when some legal
 * follow-up also survives, so a landing that is immediately trapped is refused.
 */
export function decideGreedy(obs: Observation): Decision {
  const root = stateFromObservation(obs);
  const mode = obs.mode;
  let best: { action: Action; score: number } | null = null;
  const actions = legalActions(root);
  for (const action of actions) {
    const mid = cloneState(root, false);
    if (!play(mid, action)) continue;
    let followScore = -1;
    let followOk = false;
    for (const follow of legalActions(mid)) {
      const tail = cloneState(mid, false);
      if (!play(tail, follow)) continue;
      followOk = true;
      followScore = Math.max(followScore, scoreOf(root, tail, mode));
    }
    if (!followOk) continue;
    const ranked = followScore * 10 - preference(action);
    if (!best || ranked > best.score) best = { action, score: ranked };
  }
  if (!best) {
    return { policy: 'greedy', action: { kind: 'wait' }, score: -1_000_000_000, note: 'no surviving follow-up' };
  }
  return { policy: 'greedy', action: best.action, score: best.score, note: 'two-step rollout' };
}

export function nearestBearingDistance(obs: Observation): number | null {
  const col = Math.round((obs.self.x - columnCenter(0)) / 1000);
  let best: number | null = null;
  for (const bearing of obs.bearings) {
    if (obs.taken.includes(bearing.id)) continue;
    if (bearing.pin.kind !== 'static') continue;
    const bearingCol = Math.round((bearing.pin.x - columnCenter(0)) / 1000);
    const dist = Math.abs(bearing.row - centerRow(obs.self.y)) + Math.abs(bearingCol - col);
    if (best === null || dist < best) best = dist;
  }
  return best;
}
