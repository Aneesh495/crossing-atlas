import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCampaign, runHeldOut } from '../campaign/run.ts';
import { runDemoCase, runGeneratedCase, verifyBundle, writeBundle } from '../evidence/bundle.ts';
import { TICK_HZ } from '../core/constants.ts';
import { decideGreedy } from '../plan/greedy.ts';
import { drive } from '../sim/drive.ts';
import { enqueue } from '../sim/control.ts';
import { observe } from '../sim/observe.ts';
import { step } from '../sim/step.ts';
import { startServer } from '../serve/static.ts';
import { appendChunk, createRun, ensureAhead, pruneWorld } from '../world/generate.ts';
import { railCrossable, roadSafeRun } from '../world/gaps.ts';
import { demoState, runDemoScript } from '../world/demo.ts';

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new UsageError(`${name} requires a value`);
  return value;
}

class UsageError extends Error {}

function integerFlag(name: string, fallback: string, min: number): number {
  const raw = flag(name, fallback);
  if (!/^-?\d+$/.test(raw)) throw new UsageError(`${name} must be a whole number, got ${raw}`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min) throw new UsageError(`${name} must be at least ${min}, got ${raw}`);
  return value;
}

function seedFlag(fallback: string): bigint {
  const raw = flag('--seed', fallback);
  if (!/^-?\d+$/.test(raw)) throw new UsageError(`--seed must be a decimal integer, got ${raw}`);
  return BigInt(raw);
}

function demo(): void {
  const state = demoState('collect');
  runDemoScript(state);
  const report = {
    seed: state.seed,
    ticks: state.tick,
    alive: state.player.alive,
    row: state.player.bestRow,
    bearings: state.player.bearings,
    pickups: state.pickups,
    death: state.player.death,
    hops: state.hops,
  };
  mkdirSync('build/demo', { recursive: true });
  writeFileSync('build/demo/trace.json', `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (!(state.player.alive && state.player.bestRow >= 6 && state.player.bearings >= 2)) process.exitCode = 1;
}

async function serve(): Promise<void> {
  const portText = process.env['PORT'] ?? '4173';
  const port = /^\d+$/.test(portText) ? Number(portText) : Number.NaN;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new UsageError(`PORT must be an integer from 0 to 65535, got ${portText}`);
  }
  const server = await startServer(process.cwd(), port);
  const address = server.address();
  const actual = address && typeof address === 'object' ? address.port : port;
  console.log(`http://127.0.0.1:${actual}/`);
}

function generate(): void {
  const seed = seedFlag('4');
  const count = integerFlag('--rows', '24', 0);
  if (count > 4096) throw new UsageError('--rows must be at most 4096');
  const state = createRun(seed, 'meridian', 'collect', 8);
  while (state.lanes.length < count) appendChunk(state);
  const rows = state.lanes.slice(0, count).map((lane) => ({
    row: lane.row,
    kind: lane.kind,
  }));
  console.log(JSON.stringify({ seed: seed.toString(10), certified: state.certified, rows }, null, 2));
}

function safeCheck(): void {
  const seed = seedFlag('4');
  const state = createRun(seed, 'meridian', 'collect', 8);
  const windows = [];
  for (const lane of state.lanes) {
    if (lane.kind === 'road') {
      const speed = Math.abs(lane.vehicles[0]?.speed ?? 0);
      const loop = lane.vehicles[0]?.loop ?? 1;
      const period = speed > 0 && loop % speed === 0 ? loop / speed : 0;
      windows.push({
        row: lane.row,
        period,
        column6: period > 0 ? roadSafeRun(lane.vehicles, 6, period) : 0,
      });
    } else if (lane.kind === 'rail') {
      windows.push({ row: lane.row, rail: railCrossable(lane) });
    }
  }
  drive(state, decideGreedy, 240);
  const report = {
    seed: seed.toString(10),
    windows,
    alive: state.player.alive,
    distance: state.player.bestRow,
    death: state.player.death,
    pickups: state.player.bearings,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!state.player.alive) process.exitCode = 1;
}

function race(): void {
  const seed = seedFlag('4');
  const ticks = integerFlag('--ticks', '160', 0);
  const greedy = runCampaign({ seed, biome: 'meridian', mode: 'collect', horizon: 6, ticks, policy: 'greedy' });
  const temporal = runCampaign({ seed, biome: 'meridian', mode: 'collect', horizon: 6, ticks, policy: 'temporal' });
  console.log(JSON.stringify({ greedy, temporal }, null, 2));
}

async function soak(): Promise<void> {
  const ticks = integerFlag('--ticks', '20000', 0);
  const realtime = flag('--realtime', '0') === '1';
  const mode = flag('--mode', realtime ? 'avoid' : 'collect');
  if (mode !== 'avoid' && mode !== 'collect') throw new UsageError('--mode must be collect or avoid');
  const horizon = integerFlag('--horizon', '6', 1);
  if (!realtime) {
    const summary = runCampaign({
      seed: seedFlag('4'),
      biome: 'meridian',
      mode,
      horizon,
      ticks,
      policy: 'greedy',
    });
    mkdirSync('build/soak', { recursive: true });
    writeFileSync('build/soak/summary.json', `${JSON.stringify(summary, null, 2)}\n`);
    console.log(JSON.stringify(summary, null, 2));
    if (!summary.alive || summary.pauses !== 0 || summary.resets !== 0) process.exitCode = 1;
    return;
  }
  const state = createRun(seedFlag('4'), 'meridian', mode, horizon);
  const slice = 1000 / TICK_HZ;
  while (state.player.alive && state.tick < ticks) {
    const started = performance.now();
    ensureAhead(state);
    if (!state.player.hopping && state.queue.length === 0) {
      const queued = enqueue(state, decideGreedy(observe(state)).action);
      if (!queued.accepted) enqueue(state, { kind: 'wait' });
    }
    step(state);
    pruneWorld(state);
    const remain = slice - (performance.now() - started);
    if (remain > 0) await new Promise((resolve) => setTimeout(resolve, remain));
  }
  const report = { ticks: state.tick, alive: state.player.alive, death: state.player.death, distance: state.player.bestRow, mode, horizon, realtime: true };
  console.log(JSON.stringify(report, null, 2));
  if (!state.player.alive || state.tick < ticks) process.exitCode = 1;
}

function replay(): void {
  const state = demoState('collect');
  runDemoScript(state);
  console.log(JSON.stringify({ hops: state.hops, alive: state.player.alive, bearings: state.player.bearings, tick: state.tick }, null, 2));
}

function verify(): void {
  const dir = flag('--dir', '');
  if (!dir) {
    console.error('verify needs --dir');
    process.exitCode = 2;
    return;
  }
  const result = verifyBundle(dir);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

function doctor(): void {
  const major = Number(process.versions.node.split('.')[0] ?? 0);
  let sha = 'unknown';
  try {
    sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    sha = 'unknown';
  }
  const report = {
    node: process.versions.node,
    nodeOk: major >= 24,
    sha,
    platform: process.platform,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.nodeOk) process.exitCode = 1;
}

function bench(): void {
  const summary = runCampaign({
    seed: 4n,
    biome: 'meridian',
    mode: 'collect',
    horizon: 4,
    ticks: integerFlag('--ticks', '20000', 0),
    policy: 'greedy',
  });
  console.log(JSON.stringify({ ticks: summary.ticks, milliseconds: summary.milliseconds, ticksPerSecond: summary.ticksPerSecond, alive: summary.alive }, null, 2));
}

function heldOut(): void {
  const summary = runHeldOut({
    count: integerFlag('--count', '10000', 0),
    ticks: integerFlag('--ticks', '240', 0),
    startSeed: seedFlag('10000'),
    biome: 'meridian',
    mode: flag('--mode', 'collect') === 'avoid' ? 'avoid' : 'collect',
    horizon: integerFlag('--horizon', '6', 1),
  });
  mkdirSync('build/held-out', { recursive: true });
  writeFileSync('build/held-out/summary.json', `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
  if (summary.survived !== summary.sequences) process.exitCode = 1;
}

function acceptance(): void {
  const dir = join(tmpdir(), `atlas-accept-${Date.now()}`);
  const cases = [
    runGeneratedCase('collect', 4n, 'meridian', 'collect', 3, 120),
    runDemoCase(),
  ];
  writeBundle(dir, cases, 'Acceptance bundle for Crossing Atlas.');
  const verified = verifyBundle(dir);
  const soakSummary = runCampaign({ seed: 4n, biome: 'meridian', mode: 'avoid', horizon: 4, ticks: 8000, policy: 'greedy' });
  mkdirSync('build/acceptance', { recursive: true });
  writeFileSync('build/acceptance/summary.json', `${JSON.stringify({ dir, verified, soakSummary }, null, 2)}\n`);
  console.log(JSON.stringify({ verified, soakSummary }, null, 2));
  if (!verified.ok || !soakSummary.alive) process.exitCode = 1;
}

const command = process.argv[2] ?? 'demo';
const commands: Record<string, () => void | Promise<void>> = {
  demo,
  serve,
  generate,
  'safe-check': safeCheck,
  race,
  soak,
  replay,
  verify,
  doctor,
  bench,
  acceptance,
  'held-out': heldOut,
};

const run = commands[command];
if (!run) {
  console.error(`Unknown command ${command}`);
  process.exitCode = 2;
} else {
  Promise.resolve()
    .then(run)
    .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = error instanceof UsageError ? 2 : 1;
  });
}
