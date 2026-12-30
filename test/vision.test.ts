import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { stepUntil } from '../src/sim/step.ts';
import { readFrame } from '../src/vision/read.ts';
import { paint } from '../src/view/paint.ts';
import { demoState } from '../src/world/demo.ts';

describe('rendered frames', () => {
  it('recovers lane kinds and the stride from the pixels a player would see', () => {
    const state = demoState('collect');
    stepUntil(state, 30);
    const frame = paint(state, 16, 12);
    const reading = readFrame(frame);
    const byRow = new Map(reading.lanes.map((lane) => [lane.row, lane.kind]));
    assert.equal(byRow.get(0), 'verge');
    assert.equal(byRow.get(1), 'road');
    assert.equal(byRow.get(3), 'rail');
    assert.equal(byRow.get(5), 'current');
    assert.ok(reading.player);
    assert.ok(Math.abs((reading.player?.x ?? 0) - state.player.x) < 500);
    assert.ok(Math.abs((reading.player?.y ?? 0) - state.player.y) < 500);
    assert.ok(reading.haulers.some((hauler) => hauler.row === 1));
  });
  it('keeps the player vertically continuous across the interior of a hop', () => {
    const state = demoState('collect');
    for (const cell of [16, 32, 48]) {
      for (const y of [125, 375, 625, 875, 1125, 1375, 1625, 1875]) {
        state.player.y = y;
        const reading = readFrame(paint(state, cell, 12)).player;
        assert.ok(reading);
        assert.ok(Math.abs(reading.y - y) <= Math.ceil(1000 / cell), `cell=${cell} y=${y}, decoded=${reading.y}`);
      }
    }
  });

});
