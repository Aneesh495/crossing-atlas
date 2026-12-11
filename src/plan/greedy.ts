import { centerRow, columnCenter, nearestColumn } from '../core/grid.ts';
import type { Action, Mode, SimState } from '../model/types.ts';
import type { Observation } from '../sim/observe.ts';
import { stateFromObservation } from '../sim/observe.ts';
import { legalActions } from '../sim/control.ts';
import { cloneState } from '../sim/state.ts';
import { applyAction } from './rollout.ts';

export interface Decision {
  readonly policy: 'greedy' | 'temporal' | 'sipp' | 'risk';
  readonly action: Action;
  readonly score: number;
  readonly note: string;
}

function preference(action: Action): number {
  if (action.kind === 'wait') return 1;
  switch (action.dir) {
    case 'n':
      return 0;
    case 's':
      return 4;
    case 'e':
    case 'w':
      return 3;
    default: {
      const neverDir: never = action.dir;
      return neverDir;
    }
  }
}

function play(state: SimState, action: Action): boolean {
  return applyAction(state, action);
}

/** Sideways hops may only move closer to the certified center column. */
function towardCenter(root: SimState, action: Action): boolean {
  if (action.kind !== 'hop' || (action.dir !== 'e' && action.dir !== 'w')) return true;
  const col = nearestColumn(root.player.hopping ? root.player.tx : root.player.x);
  const next = col + (action.dir === 'e' ? 1 : -1);
  return Math.abs(next - 6) < Math.abs(col - 6);
}

function scoreOf(start: SimState, next: SimState, mode: Mode): number {
  const rowGain = next.player.bestRow - start.player.bestRow;
  const gained = next.player.bearings - start.player.bearings;
  const slack = next.player.bestRow - next.player.margin;
  let score = rowGain * 1000 + slack;
  if (mode === 'collect') score += gained * 80;
  else score -= gained * 500;
  score -= next.player.idleTicks;
  // Waiting beats drifting along a verge. Forward progress still dominates.
  score -= Math.abs(nearestColumn(next.player.x) - 6) * 25;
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
  const legal = legalActions(root).filter((action) => !(action.kind === 'hop' && action.dir === 's'));
  const toward = legal.filter((action) => towardCenter(root, action));
  const actions = toward.length > 0 ? toward : legal;
  let immediate: { action: Action; score: number } | null = null;
  for (const action of actions) {
    const mid = cloneState(root, false);
    if (!play(mid, action)) continue;
    const now = scoreOf(root, mid, mode) * 10 - preference(action);
    if (!immediate || now > immediate.score) immediate = { action, score: now };
    let followScore = -1;
    let followOk = false;
    const follows = legalActions(mid).filter((follow) => !(follow.kind === 'hop' && follow.dir === 's') && towardCenter(mid, follow));
    for (const follow of follows) {
      const tail = cloneState(mid, false);
      if (!play(tail, follow)) continue;
      followOk = true;
      followScore = Math.max(followScore, scoreOf(root, tail, mode));
    }
    if (!followOk) continue;
    const ranked = followScore * 10 - preference(action);
    if (!best || ranked > best.score) best = { action, score: ranked };
  }
  if (best) return { policy: 'greedy', action: best.action, score: best.score, note: 'two-step rollout' };
  if (immediate) {
    return { policy: 'greedy', action: immediate.action, score: immediate.score, note: 'immediate rollout' };
  }
  return { policy: 'greedy', action: { kind: 'wait' }, score: -1_000_000_000, note: 'no surviving action' };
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
