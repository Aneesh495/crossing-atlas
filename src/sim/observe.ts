import type { Action, Bearing, BiomeId, Lane, Mode, Ride, SimState } from '../model/types.ts';
import { legalActions, targetFor } from './control.ts';
import { horizonFor, makeState, pressureFor } from './state.ts';

export interface SelfView {
  readonly x: number;
  readonly y: number;
  readonly hopping: boolean;
  readonly sx: number;
  readonly sy: number;
  readonly tx: number;
  readonly ty: number;
  readonly hopAge: number;
  readonly ride: Ride | null;
  readonly bearings: number;
  readonly bestRow: number;
  readonly idleTicks: number;
  readonly margin: number;
  readonly alive: boolean;
  readonly death: SimState['player']['death'];
}

/** What a controller is allowed to know. Rows above `revealRow` are omitted. */
export interface Observation {
  readonly tick: number;
  readonly seed: string;
  readonly biome: BiomeId;
  readonly mode: Mode;
  readonly horizon: number;
  readonly width: number;
  readonly pressureLimit: number;
  readonly revealRow: number;
  readonly self: SelfView;
  readonly lanes: readonly Lane[];
  readonly bearings: readonly Bearing[];
  readonly taken: readonly number[];
  readonly legal: readonly Action[];
  readonly queue: readonly Action[];
}

function copyLane(lane: Lane): Lane {
  switch (lane.kind) {
    case 'road':
      return { ...lane, vehicles: lane.vehicles.slice() };
    case 'current':
      return { ...lane, rafts: lane.rafts.slice() };
    case 'shuttle':
      return { ...lane, rafts: lane.rafts.slice() };
    case 'pad':
      return { ...lane, pads: lane.pads.slice() };
    case 'verge':
    case 'rail':
      return { ...lane };
    default: {
      const neverLane: never = lane;
      return neverLane;
    }
  }
}

export function revealRowOf(state: SimState): number {
  return state.player.bestRow + state.horizon;
}

export function observe(state: SimState): Observation {
  const revealRow = revealRowOf(state);
  const player = state.player;
  return {
    tick: state.tick,
    seed: state.seed,
    biome: state.biome,
    mode: state.mode,
    horizon: state.horizon,
    width: state.width,
    pressureLimit: state.pressureLimit,
    revealRow,
    self: {
      x: player.x,
      y: player.y,
      hopping: player.hopping,
      sx: player.sx,
      sy: player.sy,
      tx: player.tx,
      ty: player.ty,
      hopAge: player.hopAge,
      ride: player.ride ? { ...player.ride } : null,
      bearings: player.bearings,
      bestRow: player.bestRow,
      idleTicks: player.idleTicks,
      margin: player.margin,
      alive: player.alive,
      death: player.death,
    },
    lanes: state.lanes.filter((lane) => lane.row <= revealRow).map(copyLane),
    bearings: state.bearings.filter((bearing) => bearing.row <= revealRow).map((bearing) => ({ ...bearing, pin: { ...bearing.pin } })),
    taken: [...state.taken],
    legal: legalActions(state).filter((action) => {
      if (action.kind === 'wait') return true;
      const aim = targetFor(state, action.dir);
      return aim !== null && aim.row <= revealRow;
    }),
    queue: state.queue.slice(),
  };
}

/** Rebuild a simulatable state from an observation. Hidden lanes are absent. */
export function stateFromObservation(obs: Observation): SimState {
  const state = makeState({
    seed: obs.seed,
    biome: obs.biome,
    mode: obs.mode,
    horizon: obs.horizon,
    width: obs.width,
    lanes: obs.lanes.map(copyLane),
    bearings: obs.bearings.map((bearing) => ({ ...bearing, pin: { ...bearing.pin } })),
    certified: true,
  });
  // makeState applies the night horizon cap again. Restore the observation's value.
  state.horizon = obs.horizon;
  state.pressureLimit = obs.pressureLimit;
  state.tick = obs.tick;
  state.taken = new Set(obs.taken);
  state.queue = obs.queue.slice();
  state.recordHops = false;
  const self = obs.self;
  state.player = {
    x: self.x,
    y: self.y,
    hopping: self.hopping,
    sx: self.sx,
    sy: self.sy,
    tx: self.tx,
    ty: self.ty,
    hopAge: self.hopAge,
    ride: self.ride ? { ...self.ride } : null,
    alive: self.alive,
    death: self.death,
    deathTick: null,
    deathOther: null,
    bearings: self.bearings,
    bestRow: self.bestRow,
    idleTicks: self.idleTicks,
    margin: self.margin,
    leadLatched: false,
  };
  // Keep the rebuilt horizon from being capped a second time relative to biome.
  state.horizon = Math.min(obs.horizon, horizonFor(obs.biome, obs.horizon));
  state.pressureLimit = obs.pressureLimit || pressureFor(obs.biome);
  return state;
}
