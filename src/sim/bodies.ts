import { BEARING_HALF, BEARING_SIZE, BODY, BODY_HALF } from '../core/constants.ts';
import { rowCenter } from '../core/grid.ts';
import type { Motion } from '../geom/sweep.ts';
import type { Bearing, Lane } from '../model/types.ts';
import { kSpan, raftById, rearAt } from './traffic.ts';

export function playerMotion(x0: number, y0: number, x1: number, y1: number): Motion {
  return {
    x0: x0 - BODY_HALF,
    y0: y0 - BODY_HALF,
    x1: x1 - BODY_HALF,
    y1: y1 - BODY_HALF,
    w: BODY,
    h: BODY,
  };
}

export interface BearingMotion {
  readonly id: number;
  readonly via: 'ground' | 'carrier';
  readonly motion: Motion;
  readonly x: number;
  readonly y: number;
}

/** Motions of a bearing during tick t, including periodic carrier copies near [xLo, xHi). */
export function bearingMotions(
  bearing: Bearing,
  lanes: readonly Lane[],
  t: number,
  xLo: number,
  xHi: number,
): BearingMotion[] {
  const yCenter = rowCenter(bearing.row);
  const y = yCenter - BEARING_HALF;
  if (bearing.pin.kind === 'static') {
    const x = bearing.pin.x - BEARING_HALF;
    return [
      {
        id: bearing.id,
        via: 'ground',
        x: bearing.pin.x,
        y: yCenter,
        motion: { x0: x, y0: y, x1: x, y1: y, w: BEARING_SIZE, h: BEARING_SIZE },
      },
    ];
  }
  const found = raftById(lanes, bearing.pin.raftId);
  if (!found) return [];
  const raft = found.raft;
  const [k0, k1] = kSpan(raft.offset, raft.speed, raft.loop, t, xLo, xHi, raft.length);
  const out: BearingMotion[] = [];
  for (let k = k0; k <= k1; k += 1) {
    const rear0 = rearAt(raft, t, k);
    const center0 = rear0 + bearing.pin.anchor;
    const x = center0 - BEARING_HALF;
    out.push({
      id: bearing.id,
      via: 'carrier',
      x: center0,
      y: yCenter,
      motion: { x0: x, y0: y, x1: x + raft.speed, y1: y, w: BEARING_SIZE, h: BEARING_SIZE },
    });
  }
  return out;
}
