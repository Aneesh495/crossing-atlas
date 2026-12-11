# 0003. Half-open swept overlap

A body that jumps across another body between the two endpoints of a tick still collides. The test solves the time when the half-open rectangles overlap and clips that window to the half-open tick [0, 1). Touching an edge is not a hit. Overlap that begins at the next integer belongs to the next tick.

`src/geom/sweep.ts` is the session implementation. `src/oracle/overlap.ts` repeats the test without importing it. Random motions in `test/oracle.test.ts` must agree.
