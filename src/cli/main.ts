import { mkdirSync, writeFileSync } from 'node:fs';
import { demoState, runDemoScript } from '../world/demo.ts';

function demo(): void {
  const state = demoState('collect');
  runDemoScript(state);
  const report = {
    seed: state.seed,
    ticks: state.tick,
    alive: state.player.alive,
    row: state.player.bestRow,
    x: state.player.x,
    y: state.player.y,
    bearings: state.player.bearings,
    pickups: state.pickups,
    death: state.player.death,
    deathTick: state.player.deathTick,
    hops: state.hops,
    stales: state.stales.length,
  };
  mkdirSync('build/demo', { recursive: true });
  writeFileSync('build/demo/trace.json', `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  const crossed = state.player.alive && state.player.bestRow >= 6 && state.player.bearings >= 2;
  if (!crossed) process.exitCode = 1;
}

const command = process.argv[2] ?? 'demo';
if (command === 'demo') demo();
else {
  console.error(`Unknown command ${command}`);
  process.exitCode = 2;
}
