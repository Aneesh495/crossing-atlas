# 0005. One movement queue

Humans and policies call `enqueue`. The actions are wait, or a hop north, east, south, or west. The queue holds one action. A second action is a stale drop and does not replace the first. An action that is no longer legal when it is resolved is also stale.

The browser pad, the arrow keys, the greedy policy, and the time-expanded policies all use that function. A scripted demonstration uses it too.
