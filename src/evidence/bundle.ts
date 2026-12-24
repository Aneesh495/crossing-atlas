import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Dir } from '../model/actions.ts';
import type { BiomeId, DeathReason, Mode } from '../model/types.ts';
import { decideGreedy } from '../plan/greedy.ts';
import { enqueue } from '../sim/control.ts';
import { observe } from '../sim/observe.ts';
import { step } from '../sim/step.ts';
import { createRun } from '../world/generate.ts';
import { demoState, runDemoScript } from '../world/demo.ts';
import { canonical, sha256Text } from './hash.ts';

export interface HopRecord {
  readonly tick: number;
  readonly dir: Dir;
}

export interface CaseRecord {
  readonly id: string;
  readonly kind: 'generated' | 'demo';
  readonly seed: string;
  readonly biome: BiomeId;
  readonly mode: Mode;
  readonly horizon: number;
  readonly policy: 'greedy' | 'script';
  readonly ticks: number;
  readonly alive: boolean;
  readonly distance: number;
  readonly pickups: number;
  readonly death: DeathReason | null;
  readonly deathTick: number | null;
  readonly worldDigest: string;
  readonly reveals: number[];
  readonly hops: HopRecord[];
}

interface Manifest {
  readonly version: 1;
  readonly files: Record<string, string>;
}

function worldDigest(seed: bigint, biome: BiomeId, mode: Mode, horizon: number): string {
  const state = createRun(seed, biome, mode, horizon);
  const summary = state.lanes.map((lane) => {
    if (lane.kind === 'road') return { kind: lane.kind, row: lane.row, vehicles: lane.vehicles };
    if (lane.kind === 'current' || lane.kind === 'shuttle') return { kind: lane.kind, row: lane.row, rafts: lane.rafts, drift: lane.kind === 'shuttle' ? lane.drift : 0 };
    if (lane.kind === 'rail') return { kind: lane.kind, row: lane.row, period: lane.period, warn: lane.warn, occupy: lane.occupy, phase: lane.phase };
    if (lane.kind === 'pad') return { kind: lane.kind, row: lane.row, pads: lane.pads };
    return { kind: lane.kind, row: lane.row };
  });
  return sha256Text(canonical(summary));
}

export function runGeneratedCase(id: string, seed: bigint, biome: BiomeId, mode: Mode, horizon: number, ticks: number): CaseRecord {
  const digest = worldDigest(seed, biome, mode, horizon);
  const state = createRun(seed, biome, mode, horizon);
  const reveals: number[] = [];
  const limit = ticks;
  while (state.player.alive && state.tick < limit) {
    if (!state.player.hopping && state.queue.length === 0) {
      const seen = observe(state);
      const decision = decideGreedy(seen);
      if (decision.action.kind === 'hop') reveals.push(seen.revealRow);
      const queued = enqueue(state, decision.action);
      if (!queued.accepted) enqueue(state, { kind: 'wait' });
    }
    step(state);
    if (state.lanes.length > 80 && state.player.margin > 4) {
      state.lanes = state.lanes.filter((lane) => lane.row >= state.player.margin - 20);
    }
  }
  return {
    id,
    kind: 'generated',
    seed: seed.toString(10),
    biome,
    mode,
    horizon: state.horizon,
    policy: 'greedy',
    ticks: state.tick,
    alive: state.player.alive,
    distance: state.player.bestRow,
    pickups: state.player.bearings,
    death: state.player.death,
    deathTick: state.player.deathTick,
    worldDigest: digest,
    reveals,
    hops: state.hops.slice(),
  };
}

export function runDemoCase(): CaseRecord {
  const state = demoState('collect');
  state.trace = [];
  runDemoScript(state);
  const replay = demoState('collect');
  const actualReveals: number[] = [];
  let index = 0;
  while (replay.player.alive && replay.tick < state.tick) {
    const hop = state.hops[index];
    if (hop && hop.tick === replay.tick && !replay.player.hopping && replay.queue.length === 0) {
      actualReveals.push(replay.player.bestRow + replay.horizon);
      enqueue(replay, { kind: 'hop', dir: hop.dir });
      index += 1;
    }
    step(replay);
  }
  return {
    id: 'demo-script',
    kind: 'demo',
    seed: '1',
    biome: 'meridian',
    mode: 'collect',
    horizon: state.horizon,
    policy: 'script',
    ticks: state.tick,
    alive: state.player.alive,
    distance: state.player.bestRow,
    pickups: state.player.bearings,
    death: state.player.death,
    deathTick: state.player.deathTick,
    worldDigest: sha256Text('demo-strip-v1'),
    reveals: actualReveals,
    hops: state.hops.slice(),
  };
}

export function writeBundle(dir: string, cases: readonly CaseRecord[], note: string): void {
  mkdirSync(dir, { recursive: true });
  const files: Record<string, string> = {
    'cases.json': canonical({ version: 1, cases }),
    'notes.txt': `${note}\n`,
  };
  const manifest: Manifest = {
    version: 1,
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, sha256Text(text)])),
  };
  writeFileSync(join(dir, 'cases.json'), files['cases.json'] ?? '');
  writeFileSync(join(dir, 'notes.txt'), files['notes.txt'] ?? '');
  writeFileSync(join(dir, 'manifest.json'), canonical(manifest));
}

export interface VerifyFailure {
  readonly code:
    | 'checksum'
    | 'missing-entry'
    | 'input-mismatch'
    | 'horizon-mismatch'
    | 'pickup-mismatch'
    | 'distance-mismatch'
    | 'timing-mismatch'
    | 'missing-death'
    | 'unsafe-route'
    | 'policy-mismatch'
    | 'spurious-death';
  readonly detail: string;
}

function readManifest(dir: string): { manifest: Manifest; failures: VerifyFailure[] } {
  const failures: VerifyFailure[] = [];
  let raw: string;
  try {
    raw = readFileSync(join(dir, 'manifest.json'), 'utf8');
  } catch {
    return { manifest: { version: 1, files: {} }, failures: [{ code: 'missing-entry', detail: 'manifest.json' }] };
  }
  let manifest: Manifest;
  try {
    manifest = JSON.parse(raw) as Manifest;
  } catch {
    return { manifest: { version: 1, files: {} }, failures: [{ code: 'input-mismatch', detail: 'invalid manifest JSON' }] };
  }
  if (manifest === null || typeof manifest !== 'object' || manifest.version !== 1 ||
      manifest.files === null || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) {
    return { manifest: { version: 1, files: {} }, failures: [{ code: 'input-mismatch', detail: 'invalid manifest format' }] };
  }
  const expectedNames = ['cases.json', 'notes.txt'];
  for (const name of expectedNames) {
    if (!Object.hasOwn(manifest.files, name)) failures.push({ code: 'missing-entry', detail: name });
  }
  if (Object.keys(manifest.files).some((name) => !expectedNames.includes(name))) {
    failures.push({ code: 'input-mismatch', detail: 'unexpected manifest entry' });
  }
  if (failures.length > 0) return { manifest, failures };
  for (const [name, hash] of Object.entries(manifest.files)) {
    let text: string;
    try {
      text = readFileSync(join(dir, name), 'utf8');
    } catch {
      failures.push({ code: 'missing-entry', detail: name });
      continue;
    }
    const actual = sha256Text(text);
    if (actual !== hash) failures.push({ code: 'checksum', detail: name });
  }
  return { manifest, failures };
}

function replayCase(record: CaseRecord): { alive: boolean; distance: number; pickups: number; death: DeathReason | null; deathTick: number | null; ticks: number; reveals: number[] } {
  const state = record.kind === 'demo' ? demoState(record.mode) : createRun(BigInt(record.seed), record.biome, record.mode, record.horizon);
  const reveals: number[] = [];
  let index = 0;
  let guard = 0;
  while (state.player.alive && state.tick < record.ticks && guard < record.ticks + 5) {
    const hop = record.hops[index];
    if (hop && hop.tick === state.tick && !state.player.hopping && state.queue.length === 0) {
      reveals.push(state.player.bestRow + record.horizon);
      enqueue(state, { kind: 'hop', dir: hop.dir });
      index += 1;
    }
    step(state);
    guard += 1;
    if (record.kind === 'generated' && state.lanes.length > 80 && state.player.margin > 4) {
      state.lanes = state.lanes.filter((lane) => lane.row >= state.player.margin - 20);
    }
  }
  return {
    alive: state.player.alive,
    distance: state.player.bestRow,
    pickups: state.player.bearings,
    death: state.player.death,
    deathTick: state.player.deathTick,
    ticks: state.tick,
    reveals,
  };
}

export function verifyBundle(dir: string): { ok: boolean; failures: VerifyFailure[] } {
  const loaded = readManifest(dir);
  const failures = [...loaded.failures];
  if (failures.length > 0) {
    return { ok: false, failures };
  }
  let cases: CaseRecord[] = [];
  try {
    const parsed = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')) as { cases: CaseRecord[] };
    cases = parsed.cases;
  } catch {
    return { ok: false, failures: [...failures, { code: 'missing-entry', detail: 'cases.json' }] };
  }
  for (const record of cases) {
    if (record.kind === 'generated') {
      const digest = worldDigest(BigInt(record.seed), record.biome, record.mode, record.horizon);
      if (digest !== record.worldDigest) {
        failures.push({ code: 'input-mismatch', detail: record.id });
        continue;
      }
    }
    const replay = replayCase(record);
    if (replay.reveals.length === record.reveals.length) {
      for (let i = 0; i < replay.reveals.length; i += 1) {
        if (replay.reveals[i] !== record.reveals[i]) {
          failures.push({ code: 'horizon-mismatch', detail: `${record.id} hop ${i}` });
          break;
        }
      }
    } else if (record.hops.length > 0) {
      failures.push({ code: 'horizon-mismatch', detail: `${record.id} reveal count` });
    }
    if (replay.ticks !== record.ticks || replay.deathTick !== record.deathTick) {
      failures.push({ code: 'timing-mismatch', detail: record.id });
    }
    if (replay.pickups !== record.pickups) failures.push({ code: 'pickup-mismatch', detail: record.id });
    if (replay.distance !== record.distance) failures.push({ code: 'distance-mismatch', detail: record.id });
    if (record.alive && !replay.alive) {
      const sameRoute = record.policy === 'script';
      failures.push({ code: sameRoute ? 'unsafe-route' : 'missing-death', detail: record.id });
    } else if (!record.alive && replay.alive) {
      failures.push({ code: 'spurious-death', detail: record.id });
    } else if (record.death !== replay.death) {
      failures.push({ code: 'missing-death', detail: `${record.id} ${record.death} vs ${replay.death}` });
    }
    if (record.policy === 'greedy' && record.kind === 'generated') {
      const again = runGeneratedCase(record.id, BigInt(record.seed), record.biome, record.mode, record.horizon, record.ticks);
      const sameHops =
        again.hops.length === record.hops.length &&
        again.hops.every((hop, index) => hop.tick === record.hops[index]?.tick && hop.dir === record.hops[index]?.dir);
      if (!sameHops) failures.push({ code: 'policy-mismatch', detail: record.id });
    }
  }
  return { ok: failures.length === 0, failures };
}
