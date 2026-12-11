import { HALF, IDLE_PRESSURE, REAR_GAP, WIDTH } from '../core/constants.ts';
import { columnCenter, rowCenter } from '../core/grid.ts';
import type { Dir } from '../model/actions.ts';
import type {
  Action,
  Bearing,
  BiomeId,
  Counters,
  Kernel,
  Lane,
  Mode,
  Player,
  SimState,
} from '../model/types.ts';

export function blankCounters(): Counters {
  return {
    hops: 0,
    waits: 0,
    stales: 0,
    pickups: 0,
    leadWarnings: 0,
    resets: 0,
    pauses: 0,
    resumes: 0,
    restores: 0,
    divergences: 0,
    chunks: 0,
    rejectedChunks: 0,
  };
}

export function blankKernel(seed: string, biome: BiomeId, nextRow: number, nextId: number): Kernel {
  return {
    version: 1,
    seed,
    state: '0',
    nextRow,
    nextId,
    difficulty: 0,
    biome,
    lastKind: 'none',
    runLength: 0,
    certSalt: 0,
  };
}

export function makePlayer(col: number, row: number): Player {
  return {
    x: columnCenter(col),
    y: rowCenter(row),
    hopping: false,
    sx: columnCenter(col),
    sy: rowCenter(row),
    tx: columnCenter(col),
    ty: rowCenter(row),
    hopAge: 0,
    ride: null,
    alive: true,
    death: null,
    deathTick: null,
    deathOther: null,
    bearings: 0,
    bestRow: row,
    idleTicks: 0,
    margin: row - REAR_GAP,
    leadLatched: false,
  };
}

export function makeState(options: {
  seed: string;
  biome?: BiomeId;
  mode?: Mode;
  horizon?: number;
  width?: number;
  lanes: Lane[];
  bearings?: Bearing[];
  col?: number;
  row?: number;
  kernel?: Kernel;
  certified?: boolean;
}): SimState {
  const row = options.row ?? 0;
  const col = options.col ?? Math.floor((options.width ?? WIDTH) / 2);
  const biome = options.biome ?? 'meridian';
  const lanes = options.lanes.slice().sort((a, b) => a.row - b.row);
  const nextRow = lanes.length === 0 ? 0 : lanes[lanes.length - 1]!.row + 1;
  return {
    tick: 0,
    seed: options.seed,
    biome,
    mode: options.mode ?? 'collect',
    horizon: horizonFor(biome, options.horizon ?? 8),
    width: options.width ?? WIDTH,
    lanes,
    bearings: (options.bearings ?? []).slice(),
    taken: new Set(),
    player: makePlayer(col, row),
    queue: [],
    stales: [],
    pickups: [],
    kernel: options.kernel ?? blankKernel(options.seed, biome, nextRow, 1000),
    counters: blankCounters(),
    hops: [],
    certified: options.certified ?? true,
    pressureLimit: pressureFor(biome),
    recordHops: true,
    pauses: [],
    trace: null,
  };
}

export function cloneState(state: SimState, recordHops = false): SimState {
  return {
    tick: state.tick,
    seed: state.seed,
    biome: state.biome,
    mode: state.mode,
    horizon: state.horizon,
    width: state.width,
    lanes: state.lanes.slice(),
    bearings: state.bearings.slice(),
    taken: new Set(state.taken),
    player: { ...state.player },
    queue: state.queue.slice(),
    stales: state.stales.slice(),
    pickups: state.pickups.slice(),
    kernel: { ...state.kernel },
    counters: { ...state.counters },
    hops: recordHops ? state.hops.slice() : [],
    certified: state.certified,
    pressureLimit: state.pressureLimit,
    recordHops,
    pauses: state.pauses.slice(),
    trace: null,
  };
}

export function sameAction(a: Action, b: Action): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'wait' || b.kind === 'wait') return a.kind === b.kind;
  return a.dir === b.dir;
}

export function hopDirLabel(dir: Dir): Dir {
  return dir;
}

export const START_X_HINT = HALF;

export function pressureFor(biome: BiomeId): number {
  return biome === 'flood' ? 24 : IDLE_PRESSURE;
}

export function horizonFor(biome: BiomeId, requested: number): number {
  if (biome === 'night') return Math.min(requested, 4);
  return requested;
}
