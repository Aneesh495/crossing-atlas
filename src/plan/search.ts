import { HOP_TICKS } from '../core/constants.ts';
import { centerRow } from '../core/grid.ts';
import type { Action, Mode, SimState } from '../model/types.ts';
import { legalActions } from '../sim/control.ts';
import type { Observation } from '../sim/observe.ts';
import { stateFromObservation } from '../sim/observe.ts';
import { cloneState } from '../sim/state.ts';
import { laneOn } from '../sim/traffic.ts';
import type { Decision } from './greedy.ts';
import { MinHeap } from './heap.ts';
import { applyAction } from './rollout.ts';

export type SearchPolicy = 'temporal' | 'sipp' | 'risk';

interface Node {
  readonly f: number;
  readonly g: number;
  readonly state: SimState;
  readonly first: Action;
}

function signature(state: SimState): string {
  const player = state.player;
  return [
    state.tick,
    player.x,
    player.y,
    player.bestRow,
    player.idleTicks,
    player.margin,
    player.ride?.id ?? '-',
    player.bearings,
  ].join(':');
}

function riskCost(state: SimState, mode: Mode, startBearings: number): number {
  const gained = state.player.bearings - startBearings;
  const bearing = mode === 'collect' ? -gained * 30 : gained * 200;
  const slack = state.player.bestRow - state.player.margin;
  return state.tick * 4 + state.player.idleTicks * 3 + bearing + Math.max(0, 8 - slack) * 10;
}

function dominatedVerge(state: SimState, memory: Map<string, { tick: number; idle: number; margin: number }>): boolean {
  const row = centerRow(state.player.y);
  const lane = laneOn(state.lanes, row);
  if (!lane || lane.kind !== 'verge' || state.player.ride || state.player.hopping) return false;
  const key = `${row}:${state.player.x}`;
  const prev = memory.get(key);
  const current = { tick: state.tick, idle: state.player.idleTicks, margin: state.player.margin };
  if (prev && prev.tick <= current.tick && prev.idle <= current.idle && prev.margin <= current.margin) return true;
  if (!prev || current.tick < prev.tick) memory.set(key, current);
  return false;
}

/**
 * Time-expanded search over the revealed lanes.
 * Temporal A* minimizes arrival tick. SIPP adds verge-interval domination,
 * which is safe because a verge can be waited on until the margin moves.
 * Risk adds slack and pickup terms to the same successor rule.
 */
export function decideSearch(obs: Observation, policy: SearchPolicy): Decision {
  const root = stateFromObservation(obs);
  const origin = root.player.bestRow;
  const goal = origin + 5;
  const startBearings = root.player.bearings;
  const mode = obs.mode;
  const heap = new MinHeap<Node>((a, b) => a.f < b.f || (a.f === b.f && a.g < b.g));
  const seen = new Set<string>();
  const verges = new Map<string, { tick: number; idle: number; margin: number }>();
  let best: Node | null = null;
  let expansions = 0;

  const consider = (state: SimState, first: Action): void => {
    const g = policy === 'risk' ? riskCost(state, mode, startBearings) : state.tick;
    const h = Math.max(0, goal - state.player.bestRow) * HOP_TICKS;
    heap.push({ f: g + h, g, state, first });
  };

  for (const action of legalActions(root)) {
    const next = cloneState(root, false);
    if (!applyAction(next, action)) continue;
    consider(next, action);
  }

  while (heap.size > 0 && expansions < 2500) {
    const node = heap.pop();
    if (!node) break;
    expansions += 1;
    if (
      !best ||
      node.state.player.bestRow > best.state.player.bestRow ||
      (node.state.player.bestRow === best.state.player.bestRow && node.g < best.g)
    ) {
      best = node;
    }
    if (node.state.player.bestRow >= goal) {
      return { policy, action: node.first, score: -node.g, note: `reached ${goal} in ${expansions} expansions` };
    }
    const key = signature(node.state);
    if (seen.has(key)) continue;
    seen.add(key);
    if (policy === 'sipp' && dominatedVerge(node.state, verges)) continue;
    for (const action of legalActions(node.state)) {
      const next = cloneState(node.state, false);
      if (!applyAction(next, action)) continue;
      consider(next, node.first);
    }
  }

  if (best) {
    return { policy, action: best.first, score: -best.g, note: `partial search, ${expansions} expansions` };
  }
  return { policy, action: { kind: 'wait' }, score: -1_000_000_000, note: 'no legal surviving action' };
}
