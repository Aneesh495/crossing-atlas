# Reading a gap certificate

`make safe-check` builds seed 4 with `createRun` in `src/world/generate.ts`. For each road it prints the period and `roadSafeRun` for column 6, from `src/world/gaps.ts`. That number is the longest idle-safe tick run in one period. A value of at least 8 is the generator's hop certificate.

The command then drives the greedy policy for 240 ticks. A failure exits 1. The field notes in the browser show the same column windows for the next road, computed by `slackText` in `src/view/app.ts`.

The certificate is sufficient, not a claim that every smaller gap is deadly. See `docs/adr/0009-generator-gaps.md`.
