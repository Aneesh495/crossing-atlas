import { GENERATE_AHEAD, KEEP_BEHIND, WIDTH } from '../core/constants.ts';
import { columnCenter } from '../core/grid.ts';
import type { Bearing, BiomeId, Kernel, Lane, Mode, Raft, Vehicle } from '../model/types.ts';
import { nextInt, nextU64, parseDecimal, rngFromSeed, rngFromState, stateDecimal, type Rng } from '../rng/splitmix.ts';
import { makeState } from '../sim/state.ts';
import { currentCrossable, padCrossable, railCrossable, roadCrossable } from './gaps.ts';

const CENTER_COLS = [5, 6, 7] as const;

const ROAD_PAIRS = [
  { loop: 32768, speed: 128 },
  { loop: 32768, speed: 256 },
  { loop: 24576, speed: 128 },
  { loop: 24576, speed: 192 },
  { loop: 28672, speed: 128 },
  { loop: 28672, speed: 256 },
  { loop: 36864, speed: 192 },
  { loop: 36864, speed: 256 },
] as const;

const LENGTHS = [2048, 2560, 3072, 3584] as const;

interface Draw {
  readonly lanes: Lane[];
  readonly bearings: Bearing[];
  readonly kernel: Kernel;
}

function rngOf(kernel: Kernel, salt: number): Rng {
  const rng = rngFromState(parseDecimal(kernel.state));
  for (let i = 0; i < salt; i += 1) nextU64(rng);
  return rng;
}

function finish(kernel: Kernel, rng: Rng, salt: number, nextRow: number, nextId: number): Kernel {
  return {
    ...kernel,
    state: stateDecimal(rng),
    nextRow,
    nextId,
    certSalt: salt,
    difficulty: Math.min(10, Math.floor(nextRow / 24)),
  };
}

function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[nextInt(rng, items.length)];
  if (item === undefined) throw new Error('empty pick');
  return item;
}

function patternFor(rng: Rng, biome: BiomeId): Lane['kind'] {
  const bag: Lane['kind'][] = [];
  const add = (kind: Lane['kind'], n: number) => {
    for (let i = 0; i < n; i += 1) bag.push(kind);
  };
  if (biome === 'foundry') {
    add('road', 2);
    add('rail', 4);
    add('shuttle', 4);
    add('current', 1);
    add('pad', 1);
  } else if (biome === 'flood') {
    add('road', 2);
    add('current', 5);
    add('pad', 4);
    add('rail', 1);
    add('shuttle', 1);
  } else if (biome === 'night') {
    add('road', 5);
    add('rail', 3);
    add('current', 2);
    add('shuttle', 2);
    add('pad', 1);
  } else {
    add('road', 4);
    add('rail', 2);
    add('current', 3);
    add('shuttle', 2);
    add('pad', 1);
  }
  return pick(rng, bag);
}

function roadSpeedIndex(difficulty: number, biome: BiomeId, rng: Rng): number {
  let index = Math.min(ROAD_PAIRS.length - 1, difficulty + nextInt(rng, 2));
  if (biome === 'night') index = Math.min(ROAD_PAIRS.length - 1, index + 2);
  if (biome === 'flood') index = Math.max(0, index - 2);
  return index;
}

function makeVehicles(rng: Rng, startId: number, pair: { loop: number; speed: number }, sign: number): { vehicles: Vehicle[]; nextId: number } {
  const length = pick(rng, LENGTHS);
  const gap = length + 640 + pair.speed * (8 + 6) + 1000;
  const spacing = length + gap;
  let count = spacing * 3 <= pair.loop ? 3 : spacing * 2 <= pair.loop ? 2 : 1;
  const vehicles: Vehicle[] = [];
  let cursor = nextInt(rng, Math.max(1, Math.floor(pair.loop / 8))) * 8;
  let nextId = startId;
  for (let i = 0; i < count; i += 1) {
    vehicles.push({
      id: nextId,
      length,
      offset: cursor % pair.loop,
      speed: sign * pair.speed,
      loop: pair.loop,
      mark: nextInt(rng, 5),
    });
    nextId += 1;
    cursor += spacing;
  }
  return { vehicles, nextId };
}

function makeRoad(rng: Rng, row: number, id: number, difficulty: number, biome: BiomeId): { lane: Lane; nextId: number } | null {
  const sign = nextInt(rng, 2) === 0 ? -1 : 1;
  let index = roadSpeedIndex(difficulty, biome, rng);
  for (let attempt = 0; attempt < ROAD_PAIRS.length; attempt += 1) {
    const pair = ROAD_PAIRS[index];
    if (!pair) return null;
    const built = makeVehicles(rng, id, pair, sign);
    const period = pair.loop / pair.speed;
    if (roadCrossable(built.vehicles, period, CENTER_COLS)) {
      return {
        lane: { kind: 'road', row, vehicles: built.vehicles, pairId: null },
        nextId: built.nextId,
      };
    }
    index = Math.max(0, index - 1);
  }
  return null;
}

function makeRafts(rng: Rng, startId: number, speed: number, loop: number): { rafts: Raft[]; nextId: number } {
  const length = pick(rng, [3200, 4096, 4608] as const);
  const rafts: Raft[] = [];
  let nextId = startId;
  const spacing = Math.floor(loop / 2);
  const origin = nextInt(rng, 64) * 8;
  for (let i = 0; i < 2; i += 1) {
    rafts.push({
      id: nextId,
      length,
      offset: (origin + i * spacing) % loop,
      speed,
      loop,
    });
    nextId += 1;
  }
  return { rafts, nextId };
}

function makeCurrent(rng: Rng, row: number, id: number): { lane: Lane; nextId: number } | null {
  const options = [
    { loop: 32768, speed: 128 },
    { loop: 24576, speed: 96 },
    { loop: 36864, speed: 128 },
  ] as const;
  const pair = pick(rng, options);
  const sign = nextInt(rng, 2) === 0 ? -1 : 1;
  const built = makeRafts(rng, id, sign * pair.speed, pair.loop);
  const raft = built.rafts[0];
  if (!raft || !currentCrossable(raft.length, raft.speed, raft.loop)) return null;
  return { lane: { kind: 'current', row, rafts: built.rafts }, nextId: built.nextId };
}

function makeShuttle(rng: Rng, row: number, id: number): { lane: Lane; nextId: number } | null {
  const sign = nextInt(rng, 2) === 0 ? -1 : 1;
  const built = makeRafts(rng, id, sign * 96, 24576);
  const raft = built.rafts[0];
  if (!raft || !currentCrossable(raft.length, raft.speed, raft.loop)) return null;
  return {
    lane: { kind: 'shuttle', row, rafts: built.rafts, drift: sign * 48 },
    nextId: built.nextId,
  };
}

function makeRail(rng: Rng, row: number): Lane {
  const lane = { kind: 'rail' as const, row, period: 64, warn: 14, occupy: 10, phase: nextInt(rng, 64) };
  if (!railCrossable(lane)) throw new Error('rail invariant');
  return lane;
}

function makePad(rng: Rng, row: number): Lane | null {
  const phase = nextInt(rng, 32);
  const pads = [];
  for (let column = 4; column <= 8; column += 1) {
    pads.push({ column, period: 32, emerge: 24, phase });
  }
  if (!padCrossable(pads, 6)) return null;
  return { kind: 'pad', row, pads };
}

function maybeBearing(
  rng: Rng,
  mode: Mode,
  row: number,
  id: number,
  kind: Lane['kind'],
  raftId: number | null,
): { bearing: Bearing | null; nextId: number } {
  if (nextInt(rng, 5) !== 0) return { bearing: null, nextId: id };
  if (mode === 'avoid') {
    const col = nextInt(rng, 2) === 0 ? 1 : WIDTH - 2;
    return {
      bearing: { id, row, pin: { kind: 'static', x: columnCenter(col) } },
      nextId: id + 1,
    };
  }
  if (kind === 'current' && raftId !== null) {
    return {
      bearing: { id, row, pin: { kind: 'raft', raftId, anchor: 1600, row } },
      nextId: id + 1,
    };
  }
  if (kind === 'verge') {
    return {
      bearing: { id, row, pin: { kind: 'static', x: columnCenter(6) } },
      nextId: id + 1,
    };
  }
  return { bearing: null, nextId: id };
}

function drawChunk(kernel: Kernel, mode: Mode, salt: number, rows: number): Draw | null {
  const rng = rngOf(kernel, salt);
  const lanes: Lane[] = [];
  const bearings: Bearing[] = [];
  let row = kernel.nextRow;
  let nextId = kernel.nextId;
  const target = row + rows;
  if (row === 0) {
    lanes.push({ kind: 'verge', row });
    const bearing = maybeBearing(rng, mode, row, nextId, 'verge', null);
    if (bearing.bearing) bearings.push(bearing.bearing);
    nextId = bearing.nextId;
    row += 1;
  }
  while (row < target) {
    const kind = patternFor(rng, kernel.biome);
    let lane: Lane | null = null;
    let raftId: number | null = null;
    if (kind === 'road') {
      const built = makeRoad(rng, row, nextId, kernel.difficulty, kernel.biome);
      if (!built) return null;
      lane = built.lane;
      nextId = built.nextId;
    } else if (kind === 'current') {
      const built = makeCurrent(rng, row, nextId);
      if (!built) return null;
      lane = built.lane;
      nextId = built.nextId;
      if (lane.kind === 'current') raftId = lane.rafts[0]?.id ?? null;
    } else if (kind === 'shuttle') {
      const built = makeShuttle(rng, row, nextId);
      if (!built) return null;
      lane = built.lane;
      nextId = built.nextId;
    } else if (kind === 'rail') {
      lane = makeRail(rng, row);
    } else if (kind === 'pad') {
      lane = makePad(rng, row);
      if (!lane) return null;
    } else {
      lane = { kind: 'verge', row };
    }
    lanes.push(lane);
    row += 1;
    lanes.push({ kind: 'verge', row });
    const bearing = maybeBearing(rng, mode, row, nextId, 'verge', null);
    if (bearing.bearing) bearings.push(bearing.bearing);
    nextId = bearing.nextId;
    if (kind === 'current') {
      const riding = maybeBearing(rng, mode, row - 1, nextId, 'current', raftId);
      if (riding.bearing) bearings.push(riding.bearing);
      nextId = riding.nextId;
    }
    row += 1;
    if (row >= target) break;
  }
  return { lanes, bearings, kernel: finish(kernel, rng, salt, row, nextId) };
}

export function appendChunk(state: { kernel: Kernel; lanes: Lane[]; bearings: Bearing[]; mode: Mode; counters: { chunks: number; rejectedChunks: number }; certified: boolean }, rows = 8): void {
  const base = state.kernel;
  let drawn: Draw | null = null;
  let usedSalt = 0;
  for (let salt = 0; salt < 8; salt += 1) {
    usedSalt = salt;
    drawn = drawChunk(base, state.mode, salt, rows);
    if (drawn) break;
    state.counters.rejectedChunks += 1;
  }
  if (!drawn) {
    state.certified = false;
    state.counters.rejectedChunks += 1;
    const row = base.nextRow;
    const lanes: Lane[] = [];
    for (let i = 0; i < rows; i += 1) lanes.push({ kind: 'verge', row: row + i });
    drawn = {
      lanes,
      bearings: [],
      kernel: { ...base, nextRow: row + rows, certSalt: usedSalt, state: base.state },
    };
  }
  state.lanes.push(...drawn.lanes);
  state.bearings.push(...drawn.bearings);
  state.kernel = drawn.kernel;
  state.counters.chunks += 1;
}

export function ensureAhead(state: Parameters<typeof appendChunk>[0] & { player: { bestRow: number }; lanes: Lane[] }): void {
  let guard = 0;
  while (guard < 32) {
    const last = state.lanes.length === 0 ? -1 : state.lanes[state.lanes.length - 1]!.row;
    if (last >= state.player.bestRow + GENERATE_AHEAD) return;
    appendChunk(state, 8);
    guard += 1;
  }
}

export function pruneWorld(state: { player: { margin: number }; lanes: Lane[]; bearings: Bearing[] }): void {
  const keep = state.player.margin - 2;
  const floor = keep - KEEP_BEHIND;
  if (state.bearings.length > 64) {
    state.bearings = state.bearings.filter((bearing) => bearing.row >= floor);
  }
  if (state.lanes.length > 40 && state.lanes[0] && state.lanes[0].row < keep) {
    state.lanes = state.lanes.filter((lane) => lane.row >= floor);
    state.bearings = state.bearings.filter((bearing) => bearing.row >= floor);
  }
}

export function createRun(seed: bigint, biome: BiomeId, mode: Mode, horizon = 8) {
  const seedText = seed.toString(10);
  const kernel: Kernel = {
    version: 1,
    seed: seedText,
    state: stateDecimal(rngFromSeed(seed)),
    nextRow: 0,
    nextId: 1,
    difficulty: 0,
    biome,
    lastKind: 'none',
    runLength: 0,
    certSalt: 0,
  };
  const state = makeState({
    seed: seedText,
    biome,
    mode,
    horizon,
    lanes: [],
    bearings: [],
    kernel,
    certified: true,
  });
  ensureAhead(state);
  return state;
}
