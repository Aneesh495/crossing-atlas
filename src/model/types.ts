import type { Dir } from './actions.ts';

export type BiomeId = 'meridian' | 'foundry' | 'flood' | 'night';

export type LaneKind = 'verge' | 'road' | 'current' | 'rail' | 'shuttle' | 'pad';

export type Mode = 'collect' | 'avoid';

export type DeathReason =
  | 'hauler'
  | 'consist'
  | 'current'
  | 'pad'
  | 'shear'
  | 'margin'
  | 'bearing';

export interface Vehicle {
  readonly id: number;
  readonly length: number;
  readonly offset: number;
  readonly speed: number;
  readonly loop: number;
  /** Drawing variant. Collision ignores it. */
  readonly mark: number;
}

export interface Raft {
  readonly id: number;
  readonly length: number;
  readonly offset: number;
  readonly speed: number;
  readonly loop: number;
}

export interface Pad {
  readonly column: number;
  readonly period: number;
  readonly emerge: number;
  readonly phase: number;
}

export interface VergeLane {
  readonly kind: 'verge';
  readonly row: number;
}

export interface RoadLane {
  readonly kind: 'road';
  readonly row: number;
  readonly vehicles: readonly Vehicle[];
  /** Shared id when two roads were emitted as a phase-locked pair. */
  readonly pairId: number | null;
}

export interface CurrentLane {
  readonly kind: 'current';
  readonly row: number;
  readonly rafts: readonly Raft[];
}

export interface ShuttleLane {
  readonly kind: 'shuttle';
  readonly row: number;
  readonly rafts: readonly Raft[];
  /** Milli-cells per idle tick applied when the stride is not standing on a shuttle. */
  readonly drift: number;
}

export interface RailLane {
  readonly kind: 'rail';
  readonly row: number;
  readonly period: number;
  readonly warn: number;
  readonly occupy: number;
  readonly phase: number;
}

export interface PadLane {
  readonly kind: 'pad';
  readonly row: number;
  readonly pads: readonly Pad[];
}

export type Lane = VergeLane | RoadLane | CurrentLane | ShuttleLane | RailLane | PadLane;

export type BearingPin =
  | { readonly kind: 'static'; readonly x: number }
  | { readonly kind: 'raft'; readonly raftId: number; readonly anchor: number; readonly row: number };

export interface Bearing {
  readonly id: number;
  readonly row: number;
  readonly pin: BearingPin;
}

export interface Ride {
  readonly kind: 'raft' | 'shuttle';
  readonly id: number;
  readonly speed: number;
  /** World x minus the unwrapped rear of the chosen copy at the attach instant. */
  readonly anchor: number;
  readonly row: number;
}

export interface Player {
  x: number;
  y: number;
  hopping: boolean;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  hopAge: number;
  ride: Ride | null;
  alive: boolean;
  death: DeathReason | null;
  deathTick: number | null;
  deathOther: number | null;
  bearings: number;
  bestRow: number;
  idleTicks: number;
  margin: number;
  leadLatched: boolean;
}

export interface PickupEvent {
  readonly tick: number;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly via: 'ground' | 'carrier';
}

export interface StaleEvent {
  readonly tick: number;
  readonly dir: Dir | 'wait';
  readonly cause: 'buffer' | 'resolved';
}

export interface Kernel {
  readonly version: 1;
  readonly seed: string;
  readonly state: string;
  readonly nextRow: number;
  readonly nextId: number;
  readonly difficulty: number;
  readonly biome: BiomeId;
  readonly lastKind: LaneKind | 'none';
  readonly runLength: number;
  readonly certSalt: number;
}

export interface Counters {
  hops: number;
  waits: number;
  stales: number;
  pickups: number;
  leadWarnings: number;
  resets: number;
  pauses: number;
  resumes: number;
  restores: number;
  divergences: number;
  chunks: number;
  rejectedChunks: number;
}

export interface SimState {
  tick: number;
  seed: string;
  biome: BiomeId;
  mode: Mode;
  horizon: number;
  width: number;
  lanes: Lane[];
  bearings: Bearing[];
  taken: Set<number>;
  player: Player;
  queue: Action[];
  stales: StaleEvent[];
  pickups: PickupEvent[];
  kernel: Kernel;
  counters: Counters;
  /** Hops accepted by the movement API, in order. */
  hops: Array<{ tick: number; dir: Dir }>;
  certified: boolean;
  /** Idle ticks between margin steps. Flood plates use a shorter limit. */
  pressureLimit: number;
  recordHops: boolean;
  pauses: Array<{ atTick: number; kind: 'pause' | 'resume' | 'restore' | 'reset' }>;
  /** Small-timeline recorder. Null on the hot path. */
  trace: TraceFrame[] | null;
}

export interface TraceFrame {
  readonly tick: number;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly hopping: boolean;
  readonly death: DeathReason | null;
  readonly pickups: number;
  readonly rideId: number | null;
}

export interface ActionWait {
  readonly kind: 'wait';
}

export interface ActionHop {
  readonly kind: 'hop';
  readonly dir: Dir;
}

export type Action = ActionWait | ActionHop;
