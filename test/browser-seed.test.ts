import assert from 'node:assert/strict';
import { test } from 'node:test';
import { performance } from 'node:perf_hooks';
import { TICK_HZ } from '../src/core/constants.ts';
import { paint } from '../src/view/paint.ts';
import { createRun } from '../src/world/generate.ts';

test('the play form preserves exact seeds and its native keyboard controls', async (t) => {
  // Drive the actual page entry point with the native event API and capture
  // the canvas writes. The game, its random generator and painter are real.
  class Element extends EventTarget {
    value = '';
    textContent = '';
    isContentEditable = false;
    closest(selector: string): Element | null {
      return this === fields.get('#biome') && selector.includes('select') ? this : null;
    }
  }
  let pixels: Uint8ClampedArray = new Uint8ClampedArray();
  class Canvas extends Element {
    getContext() {
      return {
        createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: (image: { data: Uint8ClampedArray }) => { pixels = image.data; },
      };
    }
  }
  const fields = new Map([
    ['#board', new Canvas()],
    ...['#readout', '#windows', '#seed', '#biome', '#mode', '#session', '#policy', '#begin', '#pause',
      '#north', '#south', '#east', '#west'].map((key): [string, Element] => [key, new Element()]),
  ]);
  const callbacks: FrameRequestCallback[] = [];
  t.mock.method(performance, 'now', () => 0);
  for (const [key, value] of Object.entries({
    HTMLElement: Element, HTMLInputElement: Element, HTMLSelectElement: Element,
    HTMLButtonElement: Element, HTMLCanvasElement: Canvas, window: new EventTarget(),
    document: { querySelector: (key: string) => fields.get(key) },
    requestAnimationFrame: (cb: FrameRequestCallback) => callbacks.push(cb),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const seed = fields.get('#seed')!;
  seed.value = '4';
  await import('../src/view/app.ts');
  const start = (value: string) => {
    seed.value = value;
    fields.get('#begin')!.dispatchEvent(new Event('click'));
    callbacks.shift()!(0);
    return pixels;
  };
  const expected = (value: bigint) => paint(createRun(value, 'meridian', 'collect', 8), 16, 14).pixels;
  assert.deepEqual(start('4'), expected(4n));
  assert.deepEqual(start(' 0004 '), expected(4n));
  for (const value of [9007199254740992n, 9007199254740993n]) {
    const expectedPixels = expected(value);
    assert.ok(start(value.toString()).every((p, i) => p === expectedPixels[i]), `seed ${value} painted a different world`);
  }
  const last = pixels;
  for (const invalid of ['', '1e3', '0x20', '-1', '2.5']) {
    assert.deepEqual(start(invalid), last);
    assert.match(fields.get('#readout')!.textContent, /^Seed must be a non-negative integer\./);
  }

  function key(value: string, target: EventTarget, options: {repeat?: boolean; ctrlKey?: boolean} = {}) {
    const event = new Event('keydown', { cancelable: true });
    Object.defineProperties(event, {
      target: { value: target }, key: { value }, repeat: { value: options.repeat ?? false },
      ctrlKey: { value: options.ctrlKey ?? false },
    });
    window.dispatchEvent(event);
    return event;
  }
  const pause = fields.get('#pause')!;
  assert.equal(key('ArrowDown', fields.get('#biome')!).defaultPrevented, false,
    'the selector must keep its arrow key');
  key('p', fields.get('#biome')!);
  assert.equal(pause.textContent, 'Pause', 'typing in a selector must not pause the game');
  key('p', window, {ctrlKey: true});
  assert.equal(pause.textContent, 'Pause', 'a browser shortcut must not pause the game');
  key('p', window);
  assert.equal(pause.textContent, 'Resume');
  key('p', window, {repeat: true});
  assert.equal(pause.textContent, 'Resume', 'holding pause must not toggle repeatedly');
  key('p', window);
  assert.equal(pause.textContent, 'Pause');
  assert.equal(key('ArrowUp', window).defaultPrevented, true, 'the play area still handles movement');

  // Setup selectors apply to the next run, including Race's ghost.
  const session = fields.get('#session')!;
  const status = fields.get('#readout')!;
  session.value = 'race';
  start('4');
  assert.match(status.textContent, /Planner distance/);
  session.value = 'play';
  callbacks.shift()!(0);
  assert.match(status.textContent, /Planner distance/, 'editing the form must not disable an active race');
  start('4');
  assert.doesNotMatch(status.textContent, /Planner distance/, 'Start applies the new selection');
  // Losing the window while a movement key is down drops its keyup event.
  key('ArrowUp', window);
  window.dispatchEvent(new Event('blur'));
  for (let now = 250; now <= 2500; now += 250) callbacks.shift()!(now);
  assert.match(status.textContent, /^Distance 0$/m, 'a released key must not keep moving the player after the window loses focus');

  const readTick = () => Number(/^Tick (\d+)$/m.exec(status.textContent)![1]);
  const beforeSuspension = readTick();
  const resumedAt = 62_500;
  callbacks.shift()!(resumedAt);
  assert.equal(readTick() - beforeSuspension, 4, 'the first resumed frame has a bounded catch-up');
  const beforeNormalFrame = readTick();
  callbacks.shift()!(resumedAt + 1000 / TICK_HZ + 0.01);
  assert.equal(readTick() - beforeNormalFrame, 1, 'later frames must not pay down hidden-tab time');
  // A press during a hop must use the shared one-action engine buffer.
  // Seed 3 has a known two-hop path; a third press cannot replace the second.
  let stamp = resumedAt + 1000 / TICK_HZ + 0.01;
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) callbacks.shift()!(stamp += 1000 / TICK_HZ);
  };
  const north = fields.get('#north')!;
  const south = fields.get('#south')!;
  const reset = () => {
    seed.value = '3';
    fields.get('#begin')!.dispatchEvent(new Event('click'));
  };
  reset();
  north.dispatchEvent(new Event('click'));
  advance(1);
  north.dispatchEvent(new Event('click'));
  south.dispatchEvent(new Event('click'));
  advance(20);
  assert.match(status.textContent, /^Distance 2$/m,
    'a one-shot press during flight survives until landing; a later press cannot replace it');

  reset();
  north.dispatchEvent(new Event('click'));
  advance(1);
  north.dispatchEvent(new Event('click'));
  pause.dispatchEvent(new Event('click'));
  pause.dispatchEvent(new Event('click'));
  advance(20);
  assert.match(status.textContent, /^Distance 1$/m,
    'pausing discards the buffered second hop, not the hop already in flight');

  reset();
  north.dispatchEvent(new Event('click'));
  advance(1);
  north.dispatchEvent(new Event('click'));
  window.dispatchEvent(new Event('blur'));
  advance(20);
  assert.match(status.textContent, /^Distance 1$/m,
    'blurring discards queued movement while the current hop can finish');

});
