import { performance } from 'node:perf_hooks';
import type { BiomeId, DeathReason, Mode } from '../model/types.ts';
import { decideGreedy } from '../plan/greedy.ts';
import { decideSearch, type SearchPolicy } from '../plan/search.ts';
import { drive } from '../sim/drive.ts';
import { createRun } from '../world/generate.ts';

export interface CampaignSummary {
  readonly seed: string;
  readonly biome: BiomeId;
  readonly mode: Mode;
  readonly horizon: number;
  readonly policy: string;
  readonly requestedTicks: number;
  readonly ticks: number;
  readonly alive: boolean;
  readonly distance: number;
  readonly pickups: number;
  readonly death: DeathReason | null;
  readonly deathTick: number | null;
  readonly leadWarnings: number;
  readonly resets: number;
  readonly pauses: number;
  readonly stales: number;
  readonly milliseconds: number;
  readonly ticksPerSecond: number;
}

export interface HeldOutSummary {
  readonly sequences: number;
  readonly ticksEach: number;
  readonly survived: number;
  readonly reached: number;
  readonly deaths: Record<string, number>;
  readonly minDistance: number;
  readonly milliseconds: number;
  readonly failures: ReadonlyArray<{
    readonly seed: string;
    readonly death: DeathReason | null;
    readonly distance: number;
    readonly tick: number;
  }>;
}

/** Fresh seeds, each played from the start for a fixed tick budget. */
export function runHeldOut(options: {
  count: number;
  ticks: number;
  startSeed: bigint;
  biome: BiomeId;
  mode: Mode;
  horizon: number;
}): HeldOutSummary {
  const started = performance.now();
  const deaths: Record<string, number> = {};
  const failures: HeldOutSummary['failures'][number][] = [];
  let survived = 0;
  let reached = 0;
  let minDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < options.count; i += 1) {
    const seed = options.startSeed + BigInt(i);
    const summary = runCampaign({
      seed,
      biome: options.biome,
      mode: options.mode,
      horizon: options.horizon,
      ticks: options.ticks,
      policy: 'greedy',
    });
    if (summary.distance < minDistance) minDistance = summary.distance;
    if (summary.distance >= 8) reached += 1;
    if (summary.alive) survived += 1;
    else {
      const reason = summary.death ?? 'short';
      deaths[reason] = (deaths[reason] ?? 0) + 1;
      if (failures.length < 12) {
        failures.push({
          seed: summary.seed,
          death: summary.death,
          distance: summary.distance,
          tick: summary.deathTick ?? summary.ticks,
        });
      }
    }
  }
  return {
    sequences: options.count,
    ticksEach: options.ticks,
    survived,
    reached,
    deaths,
    minDistance: Number.isFinite(minDistance) ? minDistance : 0,
    milliseconds: Math.round(performance.now() - started),
    failures,
  };
}

export function runCampaign(options: {
  seed: bigint;
  biome: BiomeId;
  mode: Mode;
  horizon: number;
  ticks: number;
  policy: 'greedy' | SearchPolicy;
}): CampaignSummary {
  const state = createRun(options.seed, options.biome, options.mode, options.horizon);
  const started = performance.now();
  const decide =
    options.policy === 'greedy'
      ? decideGreedy
      : (obs: Parameters<typeof decideGreedy>[0]) => decideSearch(obs, options.policy as SearchPolicy);
  drive(state, decide, options.ticks);
  const milliseconds = performance.now() - started;
  const ticks = state.tick;
  return {
    seed: options.seed.toString(10),
    biome: options.biome,
    mode: options.mode,
    horizon: state.horizon,
    policy: options.policy,
    requestedTicks: options.ticks,
    ticks,
    alive: state.player.alive,
    distance: state.player.bestRow,
    pickups: state.player.bearings,
    death: state.player.death,
    deathTick: state.player.deathTick,
    leadWarnings: state.counters.leadWarnings,
    resets: state.counters.resets,
    pauses: state.counters.pauses,
    stales: state.counters.stales,
    milliseconds: Math.round(milliseconds),
    ticksPerSecond: milliseconds > 0 ? Math.round((ticks * 1000) / milliseconds) : 0,
  };
}
