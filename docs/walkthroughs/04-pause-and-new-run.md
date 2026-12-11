# Pause and a new run

Pause stops `tick` in `src/view/app.ts` before `step` is called. The tick counter in the field notes stays put. Resume continues the same session. Both events are appended to `state.pauses` and counted on `state.counters`.

New run calls `createRun` again. The previous session is dropped. A non-numeric seed sets a notice and does not replace the session. That notice stays visible because `draw` keeps it.

A paused or restarted browser session is not the 24-hour gate. That gate is the realtime soak in `docs/GATES.md`, which must run without a pause. The kernel inside a live session is the SplitMix state in `src/world/generate.ts`. A later chunk is drawn from that state, so extending the board does not depend on replaying the dropped rows.
