# Gates

Status for the source that `git rev-parse HEAD` prints when you run `make doctor`.

| Gate | State | Evidence |
| --- | --- | --- |
| Swept contacts on a tiny road and current | Passed | `make test` |
| Scripted road, rail, and raft crossing | Passed | `make demo` |
| Both pickup policies on generated plates | Passed | `test/policy.test.ts` |
| Independent overlap oracle | Passed | `test/oracle.test.ts` |
| Semantic verifier, including negative controls | Passed | `test/verify.test.ts` |
| Keyboard, pad, pause, invalid seed, watch, and race | Passed in the browser on 2026-12-10 | Local play session |
| 10,000 held-out lane sequences | Open | Run `make acceptance` for a short bundle. A 10,000-sequence profile is not the default command. |
| 100,000 headless collect ticks, seed 4, horizon 6 | Passed | Alive at tick 100000, distance 7274, 498 bearings. About 17,000 ticks per second on this machine. |
| 10 million headless ticks | Open until a soak summary reports `ticks` of at least 10000000 with `alive: true` | `make soak TICKS=10000000` |
| 24 hour wall clock, zero deaths, pauses, or resets | Open | `node dist/src/cli/main.js soak --ticks 1728000 --realtime 1`. 1,728,000 ticks at 20 Hz is 24 hours. The process must stay up. A faster soak is not this gate. |
| Publisher hopper adapter | Blocked | `docs/TARGETS.md` |

A restored or paused browser session is a different run from the wall-clock gate. The page records pause, resume, and reset on the session counters.
