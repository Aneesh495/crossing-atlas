# 0006. Hops do not inherit carrier velocity

While a stride is idle on a raft or shuttle, its center moves at that carrier's speed. A hop is a straight 8-tick interpolation from the center at departure to a target chosen then. The carrier keeps moving underneath. Landing resolves attachment from the arrival center.

This keeps the swept segment a single straight box. A planner can roll the real step function forward instead of integrating a second motion model. The cost is that a rider must time the landing rather than steering relative to the log during the hop.
