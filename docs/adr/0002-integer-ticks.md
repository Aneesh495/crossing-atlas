# 0002. Integer milli-cells and ticks

Positions are integers. One cell is 1000 milli-cells. One tick is the only moment when control is read and contacts are resolved. The play page uses 20 ticks per second. Headless runs do not sleep unless realtime mode is requested.

Integer units keep replay independent of frame rate. Render interpolation is not fed back into the session. Speeds are multiples of 8 so an 8-tick hop between column centers stays on integer coordinates.
