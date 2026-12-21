import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const cli = fileURLToPath(new URL('../src/cli/main.js', import.meta.url));

function run(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('cli numeric flags', () => {
  it('keeps valid defaults and explicit values working', () => {
    const generated = run(['generate', '--rows', '3']);
    assert.equal(generated.status, 0);
    assert.equal((JSON.parse(generated.stdout) as { rows: unknown[] }).rows.length, 3);
    const race = run(['race', '--ticks', '20', '--seed', '-1']);
    assert.equal(race.status, 0);
    assert.equal((JSON.parse(race.stdout) as { greedy: { requestedTicks: number } }).greedy.requestedTicks, 20);
  });

  it('rejects explicit flags that are missing their values instead of silently using defaults', () => {
    for (const [args, flag] of [
      [['generate', '--seed'], '--seed'],
      [['generate', '--seed', '--rows', '2'], '--seed'],
      [['generate', '--rows', ''], '--rows'],
      [['race', '--ticks'], '--ticks'],
    ] as const) {
      const result = run([...args]);
      assert.equal(result.status, 2, args.join(' '));
      assert.equal(result.stderr.trim(), flag + ' requires a value');
      assert.equal(result.stdout, '');
    }
  });

  it('rejects seeds that are not decimal integers', () => {
    for (const seed of ['abc', '0x10', '1.5']) {
      const result = run(['generate', '--seed', seed]);
      assert.equal(result.status, 2, seed);
      assert.match(result.stderr, /--seed must be a decimal integer/);
      assert.doesNotMatch(result.stderr, /\n\s+at /);
    }
  });

  it('rejects row counts that are not nonnegative whole numbers', () => {
    for (const rows of ['abc', '-3', '2.5']) {
      const result = run(['generate', '--rows', rows]);
      assert.equal(result.status, 2, rows);
      assert.match(result.stderr, /--rows must/);
    }
  });

  it('rejects tick, count, and horizon values that would run nothing or crash', () => {
    const cases: Array<[string[], RegExp]> = [
      [['race', '--ticks', 'abc'], /--ticks must be a whole number/],
      [['race', '--ticks', '-5'], /--ticks must be at least 0/],
      [['bench', '--ticks', 'abc'], /--ticks must be a whole number/],
      [['soak', '--ticks', 'abc'], /--ticks must be a whole number/],
      [['held-out', '--count', '-2', '--ticks', '5'], /--count must be at least 0/],
      [['held-out', '--count', 'abc', '--ticks', '5'], /--count must be a whole number/],
      [['soak', '--horizon', '0', '--ticks', '5'], /--horizon must be at least 1/],
    ];
    for (const [args, message] of cases) {
      const result = run(args);
      assert.equal(result.status, 2, args.join(' '));
      assert.match(result.stderr, message);
      assert.equal(result.stdout, '');
    }
  });

  it('validates soak options in realtime and headless modes', () => {
    for (const realtime of ['0', '1']) {
      for (const [flag, value, message] of [
        ['--mode', 'typo', /--mode must be collect or avoid/],
        ['--horizon', '0', /--horizon must be at least 1/],
      ] as const) {
        const result = run(['soak', '--ticks', '0', '--realtime', realtime, flag, value]);
        assert.equal(result.status, 2, result.stdout);
        assert.match(result.stderr, message);
        assert.equal(result.stdout, '');
      }
    }
    const explicit = run(['soak', '--ticks', '0', '--realtime', '1', '--mode', 'collect', '--horizon', '3']);
    assert.equal(explicit.status, 0, explicit.stderr);
    const report = JSON.parse(explicit.stdout) as { mode: string; horizon: number; realtime: boolean };
    assert.equal(report.mode, 'collect');
    assert.equal(report.horizon, 3);
    assert.equal(report.realtime, true);
  });

  it('reports an invalid PORT without a stack trace', () => {
    for (const port of ['abc', '99999', '-1']) {
      const result = run(['serve'], { PORT: port });
      assert.equal(result.status, 2, port);
      assert.match(result.stderr, /PORT must be an integer from 0 to 65535/);
      assert.doesNotMatch(result.stderr, /ERR_SOCKET_BAD_PORT/);
    }
  });
});

it('generates past the initial lookahead without changing the seeded prefix', () => {
  const short = run(['generate', '--seed', '-1', '--rows', '20']);
  const long = run(['generate', '--seed', '-1', '--rows', '75']);
  assert.equal(short.status, 0, short.stderr);
  assert.equal(long.status, 0, long.stderr);
  const prefix = JSON.parse(short.stdout) as { rows: { row: number }[] };
  const report = JSON.parse(long.stdout) as { rows: { row: number }[] };
  assert.equal(report.rows.length, 75);
  assert.deepEqual(report.rows.slice(0, prefix.rows.length), prefix.rows);
  assert.deepEqual(report.rows.map(({ row }) => row), Array.from({ length: 75 }, (_, i) => i));
  const oversized = run(['generate', '--rows', '4097']);
  assert.equal(oversized.status, 2);
  assert.match(oversized.stderr, /--rows must be at most 4096/);
  assert.equal(oversized.stdout, '');
});
