import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { runDemoCase, runGeneratedCase, verifyBundle, writeBundle, type CaseRecord } from '../src/evidence/bundle.ts';
import { canonical, sha256Text } from '../src/evidence/hash.ts';

function loadCases(dir: string): CaseRecord[] {
  const parsed = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8')) as { cases: CaseRecord[] };
  return parsed.cases;
}

function saveCases(dir: string, cases: CaseRecord[]): void {
  const files = {
    'cases.json': canonical({ version: 1, cases }),
    'notes.txt': readFileSync(join(dir, 'notes.txt'), 'utf8'),
  };
  writeFileSync(join(dir, 'cases.json'), files['cases.json']);
  writeFileSync(
    join(dir, 'manifest.json'),
    canonical({
      version: 1,
      files: {
        'cases.json': sha256Text(files['cases.json']),
        'notes.txt': sha256Text(files['notes.txt']),
      },
    }),
  );
}

describe('evidence verifier', () => {
  it('requires the versioned checksum inventory for both evidence files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'atlas-inventory-'));
    try {
      writeBundle(dir, [], 'inventory verification');
      const original = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      assert.equal(verifyBundle(dir).ok, true);
      for (const invalid of [
        { version: 1, files: {} },
        { version: 1, files: { 'cases.json': original.files['cases.json'] } },
        { version: 1, files: { 'notes.txt': original.files['notes.txt'] } },
        { ...original, version: 2 },
        { version: 1, files: null },
        null,
      ]) {
        writeFileSync(join(dir, 'manifest.json'), JSON.stringify(invalid));
        assert.equal(verifyBundle(dir).ok, false, JSON.stringify(invalid));
      }
      writeFileSync(join(dir, 'manifest.json'), '{bad json');
      assert.equal(verifyBundle(dir).ok, false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('accepts a fresh bundle and rejects semantic mutations', () => {
    const dir = mkdtempSync(join(tmpdir(), 'atlas-bundle-'));
    try {
      const cases = [
        runGeneratedCase('collect', 4n, 'meridian', 'collect', 3, 160),
        runGeneratedCase('blind', 4n, 'meridian', 'collect', 0, 400),
        runDemoCase(),
      ];
      assert.equal(cases[0]?.alive, true);
      assert.equal(cases[1]?.alive, false);
      assert.equal(cases[1]?.death, 'margin');
      writeBundle(dir, cases, 'Crossing Atlas acceptance bundle.');
      assert.equal(verifyBundle(dir).ok, true);

      const pickup = loadCases(dir);
      const first = pickup[0];
      if (!first) throw new Error('missing case');
      pickup[0] = { ...first, pickups: first.pickups + 5 };
      saveCases(dir, pickup);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'pickup-mismatch'));

      const death = loadCases(dir);
      const blind = death[1];
      if (!blind) throw new Error('missing death case');
      death[1] = { ...blind, alive: true, death: null, deathTick: null };
      saveCases(dir, death);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'missing-death'));

      const horizon = loadCases(dir);
      const crossed = horizon[0];
      if (!crossed) throw new Error('missing collect case');
      horizon[0] = { ...crossed, horizon: crossed.horizon + 3 };
      saveCases(dir, horizon);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'horizon-mismatch'));

      const route = loadCases(dir);
      const demo = route[2];
      if (!demo) throw new Error('missing demo');
      route[2] = {
        ...demo,
        hops: [{ tick: 0, dir: 'n' }],
        reveals: [demo.horizon],
        alive: true,
        death: null,
        deathTick: null,
        ticks: 80,
      };
      saveCases(dir, route);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'unsafe-route'));

      const input = loadCases(dir);
      const seeded = input[0];
      if (!seeded) throw new Error('missing seed case');
      input[0] = { ...seeded, seed: '99' };
      saveCases(dir, input);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'input-mismatch'));

      const notes = readFileSync(join(dir, 'notes.txt'), 'utf8');
      writeFileSync(join(dir, 'notes.txt'), `${notes}tamper`);
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'checksum'));

      rmSync(join(dir, 'notes.txt'));
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { files: Record<string, string> };
      manifest.files['notes.txt'] = 'abc';
      writeFileSync(join(dir, 'manifest.json'), canonical(manifest));
      assert.ok(verifyBundle(dir).failures.some((failure) => failure.code === 'missing-entry'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

it('rejects a rehashed false death time or claimed ticks after a terminal state', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-time-'));
  try {
    const dead = runGeneratedCase('blind', 4n, 'meridian', 'collect', 0, 400);
    assert.equal(dead.alive, false);
    assert.notEqual(dead.deathTick, null);
    writeBundle(dir, [dead], 'timing verification');
    assert.equal(verifyBundle(dir).ok, true);
    for (const changed of [
      { ...dead, deathTick: dead.deathTick! + 1 },
      { ...dead, ticks: dead.ticks + 7 },
      { ...dead, deathTick: null },
    ]) {
      saveCases(dir, [changed]);
      assert.ok(verifyBundle(dir).failures.some(failure => failure.code === 'timing-mismatch'));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
