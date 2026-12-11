import assert from 'node:assert/strict';
import { test } from 'node:test';
import { performance } from 'node:perf_hooks';
import { paint } from '../src/view/paint.ts';
import { createRun } from '../src/world/generate.ts';

test('the play form starts exactly the same world as the numeric CLI seed', async (t) => {
  // Drive the actual page entry point with the native event API and capture
  // the canvas writes. The game, its random generator and painter are real.
  class Element extends EventTarget {
    value = '';
    textContent = '';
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
});
