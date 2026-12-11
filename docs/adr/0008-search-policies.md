# 0008. Two-step rollout and time-expanded search

Greedy rolls each legal action through the real step function, then requires a surviving follow-up. That rejects a landing that is immediately trapped. It is the default planner because a full search on every decision is slower and, on the certified grammar, usually agrees.

Temporal search is A* on the same successors with cost equal to the tick. SIPP adds domination on verge cells: an earlier visit with no worse idle and no closer margin can wait, so a later visit to the same verge cell is pruned. Risk adds slack and pickup terms. Formal search does not use a learned value function. The certified gaps are checkable directly, and a learned policy would need a held-out training split this session does not have.
