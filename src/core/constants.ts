/**
 * Simulation units.
 * Length is an integer milli-cell. 1000 milli-cells equal one lane cell.
 * Time is an integer tick. The reference profile runs 20 ticks per second.
 * Coordinates increase east and north. The play strip is half-open in x.
 */

export const CELL = 1000;
export const HALF = 500;
export const BODY = 640;
export const BODY_HALF = 320;
export const WIDTH = 13;
export const BOARD = WIDTH * CELL;
export const HOP_TICKS = 8;
export const TICK_HZ = 20;
export const REAR_GAP = 8;
export const IDLE_PRESSURE = 40;
export const BEARING_SIZE = 240;
export const BEARING_HALF = 120;
export const LANE_INSET = 140;
export const DEFAULT_HORIZON = 8;
export const PLAN_DEPTH = 7;
export const PLAN_TIME = 180;
export const MAX_TICK = 2_000_000_000;
export const CHUNK_ROWS = 12;
export const KEEP_BEHIND = 24;
export const GENERATE_AHEAD = 28;

/** Ticks a camper can spend at the frontier before the margin arrives. */
export const MAX_FRONTIER_WAIT = REAR_GAP * IDLE_PRESSURE;
