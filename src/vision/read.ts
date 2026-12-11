import { CELL, WIDTH } from '../core/constants.ts';
import type { LaneKind } from '../model/types.ts';
import {
  CURRENT,
  HAULER,
  PAD,
  PLAYER,
  RAIL,
  ROAD,
  SHUTTLE,
  TRAIN,
  VERGE,
  dist2,
  type Rgb,
} from '../view/palette.ts';
import { rgbAt, type Pixmap } from '../view/paint.ts';

const LANES: ReadonlyArray<{ kind: LaneKind; color: Rgb }> = [
  { kind: 'verge', color: VERGE },
  { kind: 'road', color: ROAD },
  { kind: 'current', color: CURRENT },
  { kind: 'rail', color: RAIL },
  { kind: 'shuttle', color: SHUTTLE },
  { kind: 'pad', color: PAD },
];

export interface LaneReading {
  readonly row: number;
  readonly kind: LaneKind | 'unknown';
}

export interface HaulerReading {
  readonly row: number;
  readonly x: number;
  readonly length: number;
}

export interface FrameReading {
  readonly lanes: LaneReading[];
  readonly haulers: HaulerReading[];
  readonly player: { readonly x: number; readonly y: number } | null;
}

function classify(color: Rgb): LaneKind | 'train' | 'unknown' {
  if (dist2(color, TRAIN) < 80) return 'train';
  let best: LaneKind | 'unknown' = 'unknown';
  let score = 120;
  for (const lane of LANES) {
    const next = dist2(color, lane.color);
    if (next < score) {
      score = next;
      best = lane.kind;
    }
  }
  return best;
}

function sampleLane(frame: Pixmap, row: number): LaneKind | 'unknown' {
  const y = (frame.topRow - row) * frame.cell + Math.floor(frame.cell / 2);
  if (y < 0 || y >= frame.height) return 'unknown';
  const left = classify(rgbAt(frame, Math.min(frame.gutter - 1, 2), y));
  const right = classify(rgbAt(frame, frame.width - Math.min(frame.gutter - 1, 2) - 1, y));
  if (left === 'train' || right === 'train') return 'rail';
  if (left !== 'unknown') return left;
  if (right !== 'unknown') return right;
  return 'unknown';
}

function scanHaulers(frame: Pixmap, row: number): HaulerReading[] {
  const y = (frame.topRow - row) * frame.cell + Math.floor(frame.cell / 2);
  if (y < 0 || y >= frame.height) return [];
  const runs: HaulerReading[] = [];
  let start = -1;
  for (let x = 0; x <= frame.width; x += 1) {
    const color = x < frame.width ? rgbAt(frame, x, y) : PAPER_SKIP;
    const hit = x < frame.width && dist2(color, HAULER) < 80;
    if (hit && start < 0) start = x;
    if (!hit && start >= 0) {
      const end = x;
      if (end - start >= 2) {
        const centerPx = (start + end) / 2;
        const xMilli = Math.round((centerPx / frame.cell) * CELL);
        const length = Math.round(((end - start) / frame.cell) * CELL);
        runs.push({ row, x: xMilli, length });
      }
      start = -1;
    }
  }
  return runs;
}

const PAPER_SKIP: Rgb = { r: 0, g: 0, b: 0 };

function findPlayer(frame: Pixmap): { x: number; y: number } | null {
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = 0; y < frame.height; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      if (dist2(rgbAt(frame, x, y), PLAYER) > 40) continue;
      sumX += x;
      sumY += y;
      count += 1;
    }
  }
  if (count < 4) return null;
  const px = sumX / count;
  const py = sumY / count;
  const x = Math.round((px / frame.cell) * CELL);
  const rowFloat = frame.topRow + 1 - py / frame.cell;
  const y = Math.round((rowFloat - 0.5) * CELL + CELL / 2);
  return { x, y };
}

/** Read a painted frame. Lane kind comes from the ungarnished edge, not from a side channel. */
export function readFrame(frame: Pixmap): FrameReading {
  const lanes: LaneReading[] = [];
  const haulers: HaulerReading[] = [];
  const bottom = frame.topRow - frame.viewRows + 1;
  for (let row = bottom; row <= frame.topRow; row += 1) {
    const kind = sampleLane(frame, row);
    if (kind === 'unknown') continue;
    lanes.push({ row, kind });
    if (kind === 'road') haulers.push(...scanHaulers(frame, row));
  }
  return { lanes, haulers, player: findPlayer(frame) };
}

export function boardWidthCells(): number {
  return WIDTH;
}
