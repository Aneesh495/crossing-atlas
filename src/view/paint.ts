import { BOARD, CELL, WIDTH } from '../core/constants.ts';
import { centerRow } from '../core/grid.ts';
import type { Bearing, Lane, SimState } from '../model/types.ts';
import { railPhase, rearAt } from '../sim/traffic.ts';
import {
  BEARING,
  CURRENT,
  GHOST,
  HAULER,
  LAMP,
  MARGIN_LINE,
  PAD,
  PAPER,
  PLAYER,
  RAFT,
  RAIL,
  ROAD,
  SHUTTLE,
  TRAIN,
  VERGE,
  type Rgb,
} from './palette.ts';

export interface Pixmap {
  readonly width: number;
  readonly height: number;
  readonly cell: number;
  readonly topRow: number;
  readonly viewRows: number;
  readonly gutter: number;
  readonly pixels: Uint8ClampedArray;
}

function laneColor(lane: Lane): Rgb {
  switch (lane.kind) {
    case 'verge':
      return VERGE;
    case 'road':
      return ROAD;
    case 'current':
      return CURRENT;
    case 'rail':
      return RAIL;
    case 'shuttle':
      return SHUTTLE;
    case 'pad':
      return PAD;
    default: {
      const neverLane: never = lane;
      return neverLane;
    }
  }
}

function put(frame: Pixmap, x: number, y: number, color: Rgb): void {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  const index = (y * frame.width + x) * 4;
  frame.pixels[index] = color.r;
  frame.pixels[index + 1] = color.g;
  frame.pixels[index + 2] = color.b;
  frame.pixels[index + 3] = 255;
}

function fill(frame: Pixmap, x: number, y: number, w: number, h: number, color: Rgb): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(frame.width, Math.ceil(x + w));
  const y1 = Math.min(frame.height, Math.ceil(y + h));
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) put(frame, px, py, color);
  }
}

function laneTop(frame: Pixmap, row: number): number {
  return (frame.topRow - row) * frame.cell;
}

function milliX(frame: Pixmap, milli: number): number {
  return (milli / CELL) * frame.cell;
}

export function cameraTop(state: SimState, viewRows: number): number {
  const focus = Math.max(state.player.bestRow, centerRow(state.player.y));
  return focus + Math.floor(viewRows * 0.62);
}

export function paint(
  state: SimState,
  cell = 16,
  viewRows = 14,
  ghost?: { readonly x: number; readonly y: number },
): Pixmap {
  const width = WIDTH * cell;
  const height = viewRows * cell;
  const topRow = cameraTop(state, viewRows);
  const frame: Pixmap = {
    width,
    height,
    cell,
    topRow,
    viewRows,
    gutter: Math.max(3, Math.floor(cell * 0.18)),
    pixels: new Uint8ClampedArray(width * height * 4),
  };
  fill(frame, 0, 0, width, height, PAPER);
  const bottom = topRow - viewRows + 1;
  for (const lane of state.lanes) {
    if (lane.row > topRow || lane.row < bottom) continue;
    const y = laneTop(frame, lane.row);
    fill(frame, 0, y, width, cell, laneColor(lane));
    paintLane(frame, state, lane, y);
  }
  for (const bearing of state.bearings) {
    if (state.taken.has(bearing.id)) continue;
    paintBearing(frame, state, bearing);
  }
  if (ghost) paintActor(frame, ghost.x, ghost.y, GHOST);
  paintActor(frame, state.player.x, state.player.y, PLAYER);
  const marginY = laneTop(frame, state.player.margin);
  if (marginY >= 0 && marginY < height) fill(frame, 0, marginY, width, 2, MARGIN_LINE);
  return frame;
}

function paintLane(frame: Pixmap, state: SimState, lane: Lane, y: number): void {
  const inset = frame.gutter;
  if (lane.kind === 'road') {
    for (const vehicle of lane.vehicles) {
      const [k0, k1] = copySpan(vehicle.offset, vehicle.speed, vehicle.loop, vehicle.length, state.tick);
      for (let k = k0; k <= k1; k += 1) {
        const rear = rearAt(vehicle, state.tick, k);
        const x = milliX(frame, rear);
        const w = milliX(frame, vehicle.length);
        fill(frame, Math.max(inset, x), y + 3, Math.min(frame.width - inset, x + w) - Math.max(inset, x), frame.cell - 6, HAULER);
      }
    }
  } else if (lane.kind === 'current' || lane.kind === 'shuttle') {
    const dash = CURRENT;
    if (lane.kind === 'current') {
      const shift = Math.floor((state.tick * 3) % frame.cell);
      for (let x = inset; x < frame.width - inset; x += 8) {
        fill(frame, x + (shift % 8), y + frame.cell - 5, 3, 2, { r: dash.r + 30, g: dash.g + 20, b: dash.b + 10 });
      }
    }
    for (const raft of lane.rafts) {
      const [k0, k1] = copySpan(raft.offset, raft.speed, raft.loop, raft.length, state.tick);
      for (let k = k0; k <= k1; k += 1) {
        const rear = rearAt(raft, state.tick, k);
        const x = milliX(frame, rear);
        const w = milliX(frame, raft.length);
        fill(frame, Math.max(inset, x), y + 4, Math.min(frame.width - inset, x + w) - Math.max(inset, x), frame.cell - 8, RAFT);
      }
    }
  } else if (lane.kind === 'rail') {
    const phase = railPhase(lane, state.tick);
    if (phase === 'occupy') fill(frame, 0, y + 2, frame.width, frame.cell - 4, TRAIN);
    if (phase === 'warn') {
      fill(frame, inset, y + 2, 4, 4, LAMP);
      fill(frame, frame.width - inset - 4, y + 2, 4, 4, LAMP);
    }
  } else if (lane.kind === 'pad') {
    for (const pad of lane.pads) {
      const tau = (state.tick + pad.phase) % pad.period;
      if (tau >= pad.emerge) continue;
      const x = milliX(frame, pad.column * CELL);
      fill(frame, x + 2, y + 2, frame.cell - 4, frame.cell - 4, { r: 230, g: 220, b: 190 });
    }
  }
}

function paintBearing(frame: Pixmap, state: SimState, bearing: Bearing): void {
  let xMilli: number | null = null;
  if (bearing.pin.kind === 'static') xMilli = bearing.pin.x;
  else {
    const lane = state.lanes.find((item) => item.row === bearing.row);
    if (!lane || (lane.kind !== 'current' && lane.kind !== 'shuttle')) return;
    const pin = bearing.pin;
    const raft = lane.rafts.find((item) => item.id === pin.raftId);
    if (!raft) return;
    xMilli = raft.offset + raft.speed * state.tick + pin.anchor;
    if (xMilli < 0 || xMilli >= BOARD) {
      const loop = raft.loop;
      xMilli = ((xMilli % loop) + loop) % loop;
    }
  }
  if (xMilli === null) return;
  const x = milliX(frame, xMilli) - 3;
  const y = laneTop(frame, bearing.row) + Math.floor(frame.cell / 2) - 3;
  fill(frame, x, y, 6, 6, BEARING);
}

function paintActor(frame: Pixmap, xMilli: number, yMilli: number, color: Rgb): void {
  const cx = milliX(frame, xMilli);
  const row = centerRow(yMilli);
  const cy = laneTop(frame, row) + frame.cell / 2;
  const r = Math.max(3, Math.floor(frame.cell * 0.28));
  for (let dy = -r; dy <= r; dy += 1) {
    const span = r - Math.abs(dy);
    fill(frame, cx - span, cy + dy, span * 2 + 1, 1, color);
  }
  fill(frame, cx + r, cy - 1, Math.max(2, Math.floor(r / 2)), 2, color);
}

function copySpan(offset: number, speed: number, loop: number, length: number, tick: number): [number, number] {
  const base = offset + speed * tick;
  const k0 = Math.floor((-length - base) / loop) - 1;
  const k1 = Math.ceil((BOARD - base) / loop) + 1;
  return [k0, Math.min(k1, k0 + 8)];
}

export function rgbAt(frame: Pixmap, x: number, y: number): Rgb {
  const index = (y * frame.width + x) * 4;
  return {
    r: frame.pixels[index] ?? 0,
    g: frame.pixels[index + 1] ?? 0,
    b: frame.pixels[index + 2] ?? 0,
  };
}
