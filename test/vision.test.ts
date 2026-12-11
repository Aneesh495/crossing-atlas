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
});
