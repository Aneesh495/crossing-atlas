# 0009. Certify lanes by a hop-length gap

Each generated hazard is followed by a verge. Roads must show at least 8 consecutive idle-safe ticks on columns 5, 6, and 7 inside one period. Rails keep a non-occupy span of at least 18 ticks. Rafts cover a point for at least 8 ticks. Pads emerge for at least 16 ticks.

The idle-safe run is a sufficient condition for a hop onto that column, because a vehicle that misses the idle body also misses the partial entry during the hop. It is not necessary: some tighter gaps are still crossable. Failed draws are retried with a new salt. If every retry fails, the chunk becomes verges and the session is marked uncertified.
