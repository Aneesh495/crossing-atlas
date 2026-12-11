# Crossing Atlas

Crossing Atlas is a lane crossing game. Pell, the inkstride, crosses verges, roads, rails and currents on a fixed tick clock. A human player and a route planner share one movement queue: wait, or hop north, east, south or west.

Positions are integer milli-cells. A tick is the only moment when control is read and contacts are resolved. Overlap tests are swept, so a hauler that jumps across a stride between the two endpoints of a tick still collides. Touching an edge does not.

## Setup

Install [Node.js](https://nodejs.org/) 24 or newer, then:

```sh
make bootstrap
make test
make demo
```

`make demo` replays a scripted crossing of one road, one timed rail and one raft. The trace includes a bearing collected while riding the raft and a second bearing on the far verge. The process exits 0 when that crossing survives.

## Status

The movement rules, the scripted demonstration and the contact tests are in place. Route search, the browser session and the long-run gates are still being built. `docs/TARGETS.md` records the publisher hopper as a separate, permission-blocked target.
