# Assumptions

- Length is an integer milli-cell. 1000 milli-cells are one cell. The board is 13 cells wide, half-open on the right.
- Time is an integer tick. The play page and the realtime soak use 20 ticks per second. Headless commands do not sleep unless `--realtime 1` is set.
- Overlap uses half-open rectangles. Touching an edge is not a hit. Overlap at local time t = 1 belongs to the next tick.
- A hop lasts 8 ticks and is a straight interpolation in world space. Attachment velocity applies only while idle on a raft or shuttle.
- Current lanes drown a settled stride whose center is not on a raft. Shuttle lanes do not drown. An idle stride on a shuttle lane and off a shuttle drifts by the lane's drift.
- The rear margin starts eight rows behind the best row and steps forward after 40 idle ticks on the meridian, foundry, and night plates, or 24 idle ticks on the flood plate.
- Night plates cap the reveal horizon at 4 rows. Other plates use the requested horizon.
- Generated roads use speeds that divide the loop, so the traffic pattern has a short period. The generator keeps a hop-length idle gap on columns 5, 6, and 7.
- Policies see only rows at or below best row plus horizon. A human command may still aim at a hidden row if that row exists in the session.
- Replay of a policy run is the seed, the plate, the aim mode, the horizon, and the code. Greedy decisions are deterministic.
- The frame reader classifies lane color from the ungarnished edge of the painted board. It is a measurement of this client, not of any other game.
