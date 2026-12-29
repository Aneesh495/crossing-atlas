import { TICK_HZ } from '../core/constants.ts';
import type { Dir } from '../model/actions.ts';
import type { BiomeId, Mode, SimState } from '../model/types.ts';
import { decideGreedy, type Decision } from '../plan/greedy.ts';
import { decideSearch, type SearchPolicy } from '../plan/search.ts';
import { enqueue } from '../sim/control.ts';
import { observe } from '../sim/observe.ts';
import { step } from '../sim/step.ts';
import { createRun, ensureAhead, pruneWorld } from '../world/generate.ts';
import { roadSafeRun } from '../world/gaps.ts';
import { paint } from './paint.ts';

type SessionKind = 'play' | 'watch' | 'race';
type PolicyName = 'greedy' | SearchPolicy;

const board = document.querySelector('#board');
const readout = document.querySelector('#readout');
const windows = document.querySelector('#windows');
const seedInput = document.querySelector('#seed');
const biomeInput = document.querySelector('#biome');
const modeInput = document.querySelector('#mode');
const sessionInput = document.querySelector('#session');
const policyInput = document.querySelector('#policy');
const begin = document.querySelector('#begin');
const pauseButton = document.querySelector('#pause');

if (
  !(board instanceof HTMLCanvasElement) ||
  !(readout instanceof HTMLElement) ||
  !(windows instanceof HTMLElement) ||
  !(seedInput instanceof HTMLInputElement) ||
  !(biomeInput instanceof HTMLSelectElement) ||
  !(modeInput instanceof HTMLSelectElement) ||
  !(sessionInput instanceof HTMLSelectElement) ||
  !(policyInput instanceof HTMLSelectElement) ||
  !(begin instanceof HTMLButtonElement) ||
  !(pauseButton instanceof HTMLButtonElement)
) {
  throw new Error('Crossing Atlas page is missing a control');
}

const canvas: HTMLCanvasElement = board;
const status: HTMLElement = readout;
const gapNote: HTMLElement = windows;
const seedField: HTMLInputElement = seedInput;
const biomeField: HTMLSelectElement = biomeInput;
const modeField: HTMLSelectElement = modeInput;
const sessionField: HTMLSelectElement = sessionInput;
const policyField: HTMLSelectElement = policyInput;
const beginButton: HTMLButtonElement = begin;
const pauseControl: HTMLButtonElement = pauseButton;
const context = canvas.getContext('2d');
if (!context) throw new Error('Canvas is unavailable');
const ink = context;

let human: SimState | null = null;
let ghost: SimState | null = null;
let session: SessionKind = 'play';
let paused = false;
let notice: string | null = null;
let held: Dir | null = null;
let pointerStart: { id: number; x: number; y: number } | null = null;

function selectedBiome(): BiomeId {
  const value = biomeField.value;
  if (value === 'foundry' || value === 'flood' || value === 'night' || value === 'meridian') return value;
  return 'meridian';
}

function selectedMode(): Mode {
  return modeField.value === 'avoid' ? 'avoid' : 'collect';
}

function selectedSession(): SessionKind {
  if (sessionField.value === 'watch' || sessionField.value === 'race') return sessionField.value;
  return 'play';
}

function selectedPolicy(): PolicyName {
  if (policyField.value === 'temporal' || policyField.value === 'sipp' || policyField.value === 'risk') return policyField.value;
  return 'greedy';
}

function decide(state: SimState): Decision {
  const observation = observe(state);
  const policy = selectedPolicy();
  if (policy === 'greedy') return decideGreedy(observation);
  return decideSearch(observation, policy);
}

function mark(state: SimState, kind: 'pause' | 'resume' | 'reset'): void {
  state.pauses.push({ atTick: state.tick, kind });
  if (kind === 'pause') state.counters.pauses += 1;
  if (kind === 'resume') state.counters.resumes += 1;
  if (kind === 'reset') state.counters.resets += 1;
}

function start(): void {
  const text = seedField.value.trim();
  if (!/^\d+$/.test(text)) {
    notice = 'Seed must be a non-negative integer.';
    return;
  }
  const seed = BigInt(text);
  notice = null;
  session = selectedSession();
  human = createRun(seed, selectedBiome(), selectedMode(), 8);
  ghost = session === 'race' ? createRun(seed, selectedBiome(), selectedMode(), 8) : null;
  human.counters.resets += 1;
  paused = false;
  pauseControl.textContent = 'Pause';
  held = null;
  pointerStart = null;
}

// One-shot input uses the same bounded queue as the simulation. Unlike
// held-key repetition, it may arrive while the player is still in flight.
function queueHumanHop(dir: Dir): void {
  if (!human || paused || session === 'watch') return;
  enqueue(human, { kind: 'hop', dir });
}

function clearManualInput(): void {
  held = null;
  pointerStart = null;
  if (human && session !== 'watch') human.queue.length = 0;
}

function act(state: SimState, dir: Dir | null, planner: boolean): void {
  if (!state.player.alive || state.player.hopping || state.queue.length > 0) return;
  if (planner) {
    enqueue(state, decide(state).action);
    return;
  }
  if (dir) enqueue(state, { kind: 'hop', dir });
}

function tick(): void {
  if (!human || paused) return;
  ensureAhead(human);
  if (session === 'watch') act(human, null, true);
  else act(human, held, false);
  step(human);
  pruneWorld(human);
  if (ghost && session === 'race') {
    ensureAhead(ghost);
    act(ghost, null, true);
    step(ghost);
    pruneWorld(ghost);
  }
}

function draw(): void {
  if (!human) return;
  const ghostPoint = ghost && session === 'race' ? { x: ghost.player.x, y: ghost.player.y } : undefined;
  const frame = paint(human, 16, 14, ghostPoint);
  canvas.width = frame.width;
  canvas.height = frame.height;
  const image = ink.createImageData(frame.width, frame.height);
  image.data.set(frame.pixels);
  ink.putImageData(image, 0, 0);
  const player = human.player;
  const lines = [
    `Tick ${human.tick}`,
    `Distance ${player.bestRow}`,
    `Bearings ${player.bearings}`,
    `Margin row ${player.margin}`,
    player.alive ? 'On the plate' : `Stopped: ${player.death} at tick ${player.deathTick}`,
  ];
  if (ghost && session === 'race') {
    lines.push(`Planner distance ${ghost.player.bestRow}`);
    lines.push(ghost.player.alive ? 'Planner still moving' : `Planner stopped: ${ghost.player.death}`);
  }
  status.textContent = notice ? `${notice}\n${lines.join('\n')}` : lines.join('\n');
  gapNote.textContent = slackText(human);
}

function slackText(state: SimState): string {
  const row = state.player.bestRow + 1;
  const lane = state.lanes.find((item) => item.row === row && item.kind === 'road');
  if (!lane || lane.kind !== 'road') return 'The next row is not a road.';
  const speed = Math.abs(lane.vehicles[0]?.speed ?? 0);
  const loop = lane.vehicles[0]?.loop ?? 0;
  if (speed === 0 || loop % speed !== 0) return 'This road has no repeating gap.';
  const period = loop / speed;
  const parts = [5, 6, 7].map((col) => `${col}:${roadSafeRun(lane.vehicles, col, period)}`);
  return `Safe ticks by column ${parts.join('  ')}`;
}

function keyDir(key: string): Dir | null {
  if (key === 'arrowup' || key === 'w') return 'n';
  if (key === 'arrowdown' || key === 's') return 's';
  if (key === 'arrowleft' || key === 'a') return 'w';
  if (key === 'arrowright' || key === 'd') return 'e';
  return null;
}

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, select, textarea'))) return;

  const key = event.key.toLowerCase();
  const dir = keyDir(key);
  if (dir) {
    event.preventDefault();
    if (paused) return;
    if (!event.repeat) queueHumanHop(dir);
    held = dir;
  } else if (key === 'p' && !event.repeat) {
    togglePause();
  }
});

window.addEventListener('keyup', (event) => {
  const dir = keyDir(event.key.toLowerCase());
  if (dir && held === dir) held = null;
});
// Browsers can deliver keyup to another window or tab after losing focus.
window.addEventListener('blur', clearManualInput);


function bindPad(id: string, dir: Dir): void {
  const button = document.querySelector(id);
  if (!(button instanceof HTMLButtonElement)) return;
  button.addEventListener('click', () => {
    queueHumanHop(dir);
  });
}

bindPad('#north', 'n');
bindPad('#west', 'w');
bindPad('#east', 'e');
bindPad('#south', 's');

board.addEventListener('pointerdown', (event) => {
  if (paused || !event.isPrimary || event.button !== 0) return;
  pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
});

board.addEventListener('pointerup', (event) => {
  if (pointerStart?.id !== event.pointerId) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  pointerStart = null;
  if (Math.hypot(dx, dy) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) queueHumanHop(dx > 0 ? 'e' : 'w');
  else queueHumanHop(dy > 0 ? 's' : 'n');
});

board.addEventListener('pointercancel', (event) => {
  if (pointerStart?.id === event.pointerId) pointerStart = null;
});

function togglePause(): void {
  if (!human) return;
  paused = !paused;
  // Paused time does not retain movement or incomplete gestures. A fresh
  // command after resuming is required, preventing surprise hops.
  clearManualInput();
  mark(human, paused ? 'pause' : 'resume');
  pauseControl.textContent = paused ? 'Resume' : 'Pause';
}

beginButton.addEventListener('click', start);
pauseControl.addEventListener('click', togglePause);
seedField.addEventListener('change', () => {
  if (seedField.value.trim() !== '' && !/^\d+$/.test(seedField.value.trim())) {
    notice = 'Seed must be a non-negative integer.';
  }
});

start();
let last = performance.now();
let accumulator = 0;
const slice = 1000 / TICK_HZ;
const maxStepsPerFrame = 4;
function frame(now: number): void {
  // Do not keep replaying time spent in a suspended tab.
  accumulator += Math.min(now - last, maxStepsPerFrame * slice);
  last = now;
  let guard = 0;
  while (accumulator >= slice && guard < maxStepsPerFrame) {
    tick();
    accumulator -= slice;
    guard += 1;
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
