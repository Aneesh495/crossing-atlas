# 0011. Read the painted frame

The frame reader does not receive the session. It classifies lane color from the ungarnished edge of the bitmap produced by `paint`, and it finds haulers and the stride by color blobs. Entity pixels are inset so they do not paint that edge, except a train, which fills the lane and is read as rail.

`test/vision.test.ts` checks the demonstration board after 30 ticks. This measures the original client. It is not a reader for any other game.
