# Replay a death

Start the page with `make play` and leave the session on Play. If you hop north on seed 4 at once, the hauler on the first road stops the run. The field notes name the reason and the tick. That is the same contact the waiting script records in `test/step.test.ts`.

`make replay` prints the surviving demonstration hop list instead. To inspect a failed bundle, change the hop list so the first hop is north at tick 0 and the claim still says the stride lived, recompute the manifest hashes, and run the verifier. `test/verify.test.ts` expects the code `unsafe-route`.

The independent oracle reads a trace from `state.trace` and checks the death tick against its own overlap test in `src/oracle/audit.ts`.
