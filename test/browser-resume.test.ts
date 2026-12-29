import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { startServer } from '../src/serve/static.ts';

const run = promisify(execFile);
const browser = [process.env.CHROME_BIN, 'google-chrome', 'chromium']
  .filter((path): path is string => Boolean(path))
  .find(path => spawnSync(path, ['--version'], { timeout: 3000 }).status === 0);

test('Chrome bounds resume catch-up and ignores canceled swipes', {
  skip: !browser && !process.env.CI ? 'Chrome is not installed' : false,
  timeout: 25_000,
}, async () => {
  assert.ok(browser, 'The browser regression requires Chrome in CI');
  const root = mkdtempSync(join(tmpdir(), 'crossing-browser-'));
  const server = await startServer(root, 0);
  try {
    symlinkSync(resolve('dist'), join(root, 'dist'), 'dir');
    const marker = '<script type="module" src="/dist/src/view/app.js"></script>';
    const html = readFileSync('web/index.html', 'utf8');
    assert.ok(html.includes(marker), 'use the same app entry point as the game');
    const harness = `<script type="module">
      const next = [];
      performance.now = () => 0;
      window.requestAnimationFrame = callback => next.push(callback);
      await import('/dist/src/view/app.js');
      const positions = [];
      for (const stamp of [50, 60100, 60150]) {
        next.shift()(stamp);
        positions.push(/Tick (\\d+)/.exec(document.getElementById('readout').textContent)[1]);
      }
      document.body.dataset.resumeTicks = positions.join(',');
      const canvas = document.getElementById('board');
      const begin = document.getElementById('begin');
      document.getElementById('seed').value = '3';
      const emit = (type, pointerId, clientY, isPrimary = true) => {
        canvas.dispatchEvent(new PointerEvent(type, {
          pointerId, clientX: 80, clientY, pointerType: 'touch', isPrimary,
        }));
      };
      let stamp = 60150;
      const advanceAndMeasure = (ticks = 12) => {
        for (let i = 0; i < ticks; i++) next.shift()(stamp += 50);
        return /Distance (\\d+)/.exec(document.getElementById('readout').textContent)[1];
      };
      begin.click();
      emit('pointerdown', 7, 100);
      emit('pointercancel', 7, 100);
      emit('pointerup', 7, 35);
      const canceled = advanceAndMeasure();
      begin.click();
      emit('pointerdown', 8, 100);
      emit('pointerup', 11, 35, false);
      const wrongPointer = advanceAndMeasure();
      emit('pointerup', 8, 35);
      const valid = advanceAndMeasure();
      document.body.dataset.swipeDistances = [canceled, wrongPointer, valid].join(',');
      const pause = document.getElementById('pause');
      const north = document.getElementById('north');
      begin.click();
      north.click();
      pause.click();
      pause.click();
      const beforePause = advanceAndMeasure();
      begin.click();
      pause.click();
      window.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowUp', bubbles:true}));
      window.dispatchEvent(new KeyboardEvent('keyup', {key:'ArrowUp', bubbles:true}));
      north.click();
      emit('pointerdown', 12, 100);
      emit('pointerup', 12, 35);
      pause.click();
      const duringPause = advanceAndMeasure();
      north.click();
      const resumed = advanceAndMeasure();
      document.body.dataset.pauseDistances = [beforePause, duringPause, resumed].join(',');
      const south = document.getElementById('south');
      begin.click();
      north.click();
      next.shift()(stamp += 50);
      north.click();
      south.click();
      const buffered = advanceAndMeasure(20);
      begin.click();
      north.click();
      next.shift()(stamp += 50);
      north.click();
      pause.click();
      pause.click();
      const cleared = advanceAndMeasure(20);
      document.body.dataset.flightDistances = [buffered, cleared].join(',');
    </script>`;
    writeFileSync(join(root, 'resume.html'), html.replace(marker, harness));
    const port = (server.address() as AddressInfo).port;
    const { stdout } = await run(browser, [
      '--headless', '--no-sandbox', '--disable-dev-shm-usage',
      '--no-first-run', '--disable-background-networking', '--disable-gpu',
      `--user-data-dir=${join(root, 'profile')}`,
      '--virtual-time-budget=3000', '--dump-dom', `http://127.0.0.1:${port}/resume.html`,
    ], { timeout: 18_000 });
    assert.match(stdout, /data-resume-ticks="1,5,6"/,
      'one regular frame after reactivation should advance by exactly one tick');
    assert.match(stdout, /data-swipe-distances="0,0,1"/,
      'only the matching pointer of a live gesture may enqueue a hop');
    assert.match(stdout, /data-pause-distances="0,0,1"/,
      'pause must discard queued movement and fresh resumed input must still work');
    assert.match(stdout, /data-flight-distances="2,1"/,
      'the in-flight buffer keeps the first request, and pause clears it');
  } finally {
    await new Promise<void>((resolveClose, reject) => {
      server.close(error => error ? reject(error) : resolveClose());
      server.closeAllConnections();
    });
    rmSync(root, { recursive: true, force: true });
  }
});
