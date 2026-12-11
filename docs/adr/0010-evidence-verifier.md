# 0010. Verify semantics after the hashes

A bundle is a manifest of SHA-256 hashes plus `cases.json`. The verifier checks the hashes, then regenerates the world from the seed and compares a digest, replays the hop list, rebuilds reveal rows from best row plus the claimed horizon, and re-runs the greedy policy.

Recomputing the manifest hash does not make a false pickup total, a deleted death, a changed horizon, or a substituted hop list pass. Those cases are in `test/verify.test.ts`. A missing file and a corrupt byte fail before the semantic checks.
