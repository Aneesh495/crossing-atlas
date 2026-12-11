import { BOARD, CELL, HALF, WIDTH } from './constants.ts';
import { AtlasError } from './error.ts';

export function columnCenter(col: number): number {
  return col * CELL + HALF;
}

export function rowCenter(row: number): number {
  return row * CELL + HALF;
}

export function centerRow(y: number): number {
  if (!Number.isInteger(y)) throw new AtlasError('grid', `y ${y} is not integral`);
  return Math.floor(y / CELL);
}

export function nearestColumn(x: number): number {
  return Math.round((x - HALF) / CELL);
}

export function onBoard(x: number): boolean {
  return x >= 0 && x < BOARD;
}

export function columnInRange(col: number, width = WIDTH): boolean {
  return col >= 0 && col < width;
}

export function isColumnCenter(x: number): boolean {
  return Number.isInteger(x) && modCell(x) === HALF;
}

function modCell(x: number): number {
  const r = x % CELL;
  return r < 0 ? r + CELL : r;
}
