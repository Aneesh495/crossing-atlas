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
import { createRun, ensureAhead, pruneWorld } from '../world/generate.ts';
import { railCrossable, roadSafeRun } from '../world/gaps.ts';
import { demoState, runDemoScript } from '../world/demo.ts';

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith('--') ? value : fallback;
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
  const port = Number(process.env['PORT'] ?? 4173);
  const server = await startServer(process.cwd(), port);
  const address = server.address();
  const actual = address && typeof address === 'object' ? address.port : port;
  console.log(`http://127.0.0.1:${actual}/`);
}

function generate(): void {
  const seed = BigInt(flag('--seed', '4'));
  const state = createRun(seed, 'meridian', 'collect', 8);
  const rows = state.lanes.slice(0, Number(flag('--rows', '24'))).map((lane) => ({
    row: lane.row,
    kind: lane.kind,
  }));
  console.log(JSON.stringify({ seed: seed.toString(10), certified: state.certified, rows }, null, 2));
}

function safeCheck(): void {
  const seed = BigInt(flag('--seed', '4'));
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
  const seed = BigInt(flag('--seed', '4'));
  const ticks = Number(flag('--ticks', '160'));
  const greedy = runCampaign({ seed, biome: 'meridian', mode: 'collect', horizon: 6, ticks, policy: 'greedy' });
  const temporal = runCampaign({ seed, biome: 'meridian', mode: 'collect', horizon: 6, ticks, policy: 'temporal' });
  console.log(JSON.stringify({ greedy, temporal }, null, 2));
}

async function soak(): Promise<void> {
  const ticks = Number(flag('--ticks', '20000'));
  const realtime = flag('--realtime', '0') === '1';
  if (!realtime) {
    const summary = runCampaign({
      seed: BigInt(flag('--seed', '4')),
      biome: 'meridian',
      mode: flag('--mode', 'collect') === 'avoid' ? 'avoid' : 'collect',
      horizon: Number(flag('--horizon', '6')),
      ticks,
      policy: 'greedy',
    });
    mkdirSync('build/soak', { recursive: true });
    writeFileSync('build/soak/summary.json', `${JSON.stringify(summary, null, 2)}\n`);
    console.log(JSON.stringify(summary, null, 2));
    if (!summary.alive || summary.pauses !== 0 || summary.resets !== 0) process.exitCode = 1;
    return;
  }
  const state = createRun(BigInt(flag('--seed', '4')), 'meridian', 'avoid', 6);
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
  const report = { ticks: state.tick, alive: state.player.alive, death: state.player.death, distance: state.player.bestRow, realtime: true };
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
    ticks: Number(flag('--ticks', '20000')),
    policy: 'greedy',
  });
  console.log(JSON.stringify({ ticks: summary.ticks, milliseconds: summary.milliseconds, ticksPerSecond: summary.ticksPerSecond, alive: summary.alive }, null, 2));
}

function heldOut(): void {
  const summary = runHeldOut({
    count: Number(flag('--count', '10000')),
    ticks: Number(flag('--ticks', '240')),
    startSeed: BigInt(flag('--seed', '10000')),
    biome: 'meridian',
    mode: flag('--mode', 'collect') === 'avoid' ? 'avoid' : 'collect',
    horizon: Number(flag('--horizon', '6')),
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
  Promise.resolve(run()).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
