# Crossing Atlas

Crossing Atlas is a lane crossing game. Pell, the inkstride, crosses verges, roads, rails, currents, shuttles, and temporary pads. A human and a route planner share one movement queue: wait, or hop north, east, south, or west.

Positions are integer milli-cells. Contacts are resolved on integer ticks with a swept test, so a hauler that jumps across a stride between the endpoints of a tick still collides. Touching an edge does not.

## Setup

Install [Node.js](https://nodejs.org/) 24 or newer.

```sh
make bootstrap
make test
make demo
make play
```

`make play` serves the board at `http://127.0.0.1:4173/`. If that port is taken, set `PORT`. Arrow keys, WASD, the pad, and a swipe on the board hop one cell. Pause holds the tick. Watch planner runs the selected policy. Race the planner draws the policy as a second stride on the same seed.

`make demo` replays a fixed crossing of one road, one timed rail, and one raft. It collects a bearing while riding the raft and a second bearing on the far verge.

## Commands

| Command | What it checks |
| --- | --- |
| `make doctor` | Node version and source revision |
| `make test` | Contact, policy, oracle, vision, and verifier tests |
| `make demo` | Scripted road, rail, and raft crossing |
| `make safe-check` | Hop-length gaps, then a greedy run |
| `make race` | Greedy and temporal search on one seed |
| `make soak` | Headless greedy survival. `TICKS=20000` by default |
| `make held-out` | 10,000 fresh seeds, 240 ticks each. `COUNT` changes the sample |
| `make replay` | Demonstration hop list |
| `make bench` | Ticks per second for a headless run |
| `make acceptance` | A small evidence bundle plus a short avoid-mode soak |
| `make verify DIR=path` | Check an existing bundle |
| `make docs` | Render the diagram sources |

The 24-hour wall-clock run and the publisher game are open or blocked. See [docs/GATES.md](docs/GATES.md) and [docs/TARGETS.md](docs/TARGETS.md).

## Layout

- `src/sim` steps the board and the shared queue.
- `src/geom` is the swept overlap test. `src/oracle` repeats it independently.
- `src/world` generates plates and checks hop-length gaps.
- `src/plan` is the two-step policy and the time-expanded search.
- `src/evidence` writes and verifies bundles.
- `src/view` paints the board. `src/vision` reads that bitmap.
- `docs/adr` records the decisions. `docs/walkthroughs` walks four paths through the source.

## Assumptions

Units, horizons, and what a headless soak does not prove are in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).
