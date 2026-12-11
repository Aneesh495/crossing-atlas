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
