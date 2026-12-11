import { CELL } from '../core/constants.ts';
import { columnCenter, columnInRange, nearestColumn, onBoard, rowCenter, centerRow } from '../core/grid.ts';
import { DIRS, dirDelta, type Dir } from '../model/actions.ts';
import type { Action, SimState } from '../model/types.ts';
import { laneOn } from './traffic.ts';

export interface Aim {
  readonly x: number;
  readonly y: number;
  readonly row: number;
  readonly col: number | null;
}

function staticKind(kind: string): boolean {
  return kind === 'verge' || kind === 'road' || kind === 'rail' || kind === 'pad';
}

/** World-space landing point for a hop that starts at the player's current aim base. */
export function targetFor(state: SimState, dir: Dir): Aim | null {
  const player = state.player;
  const baseX = player.hopping ? player.tx : player.x;
  const baseY = player.hopping ? player.ty : player.y;
  const { dx, dy } = dirDelta(dir);
  const destRow = centerRow(baseY) + dy;
  if (destRow < 0) return null;
  const lane = laneOn(state.lanes, destRow);
  if (!lane) return null;
  let x = baseX + dx * CELL;
  const y = rowCenter(destRow);
  if (staticKind(lane.kind)) {
    const col = nearestColumn(x);
    if (!columnInRange(col, state.width)) return null;
    x = columnCenter(col);
    return { x, y, row: destRow, col };
  }
  if (!onBoard(x)) return null;
  return { x, y, row: destRow, col: null };
}

export interface EnqueueResult {
  readonly accepted: boolean;
  readonly reason?: 'dead' | 'stale' | 'illegal';
}

/**
 * Shared movement API. Players and policies both enqueue. The buffer holds one
 * action. A second action is a stale drop and does not replace the first.
 */
export function enqueue(state: SimState, action: Action): EnqueueResult {
  if (!state.player.alive) return { accepted: false, reason: 'dead' };
  if (state.queue.length >= 1) {
    state.stales.push({
      tick: state.tick,
      dir: action.kind === 'hop' ? action.dir : 'wait',
      cause: 'buffer',
    });
    state.counters.stales += 1;
    return { accepted: false, reason: 'stale' };
  }
  if (action.kind === 'hop' && !targetFor(state, action.dir)) {
    return { accepted: false, reason: 'illegal' };
  }
  state.queue.push(action);
  return { accepted: true };
}

export function legalActions(state: SimState): Action[] {
  if (!state.player.alive) return [];
  const actions: Action[] = [{ kind: 'wait' }];
  for (const dir of DIRS) {
    if (targetFor(state, dir)) actions.push({ kind: 'hop', dir });
  }
  return actions;
}
