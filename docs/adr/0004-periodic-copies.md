# 0004. Periodic copies of linear motion

A vehicle's rear at tick t is `offset + speed * t`, plus `k * loop` for each copy. Copies move linearly, so the swept test does not have to special-case a wrap inside one tick. The loop is large enough that only a few copies can meet the board.

Generated roads choose a speed that divides the loop. The pattern period is then `loop / speed`, which stays under a few hundred ticks and can be scanned for a hop-length gap.
