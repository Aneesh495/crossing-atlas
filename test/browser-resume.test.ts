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

test('Chrome resumes the game without draining time spent in a suspended tab', {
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
  } finally {
    await new Promise<void>((resolveClose, reject) => {
      server.close(error => error ? reject(error) : resolveClose());
      server.closeAllConnections();
    });
    rmSync(root, { recursive: true, force: true });
  }
});
