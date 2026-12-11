# Demonstration crossing

The integrated demonstration is a fixed strip in `src/world/demo.ts`. Row 1 is a road whose hauler reaches the start column after the stride has left. Row 3 is a rail whose occupy window opens at tick 36. Row 5 is a current with one raft that covers the start column at tick 40. A bearing is pinned to that raft, and another sits on the far verge.

`runDemoScript` enqueues north hops at ticks 0, 8, 16, 24, 32, and 40 through `enqueue` in `src/sim/control.ts`. `make demo` writes `build/demo/trace.json` and exits 0 when the stride is alive on row 6 with both bearings. The first pickup is marked `carrier`.

Waiting on the road instead of leaving is the contact check in `test/step.test.ts`. The same hauler then stops the run.
