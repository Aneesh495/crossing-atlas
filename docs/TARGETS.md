# Publisher hopper target

Checked 2026-12-10. The named target is Hipster Whale's Crossy Road. This repository does not integrate that game.

## What was inspected

- https://www.crossyroad.com/ marketing page, copyright 2024 Hipster Whale. No control API, bot SDK, or permitted automation channel is documented.
- https://www.crossyroad.com/updates lists product updates through November 2026, including Crossy Road Rush on Apple Arcade and rotating world events. None describe an external control interface.
- https://www.hipsterwhale.com/ gives a business contact and does not publish a modding or research API.
- https://www.crossyroad.com/crossy-road-classic-press-kit is a press kit, not a control specification.

A third-party page at crossyroad.app publishes terms that forbid automated access. That site is not treated here as the publisher's terms.

## Coverage

| Target | Status | Allowed interface | Next check |
| --- | --- | --- | --- |
| Crossy Road commercial clients | Permission-blocked | None documented | A written permit from Hipster Whale naming the build, mode, and control channel |
| Crossing Atlas original session | Implemented | The shared wait/hop queue, keyboard, pointer, and the painted frame | `make demo` and `make play` |

No publisher build was pinned, because there is no permitted channel to drive one. Road, river, rail, drift, and pickup behavior in this repository are original rules, not a claim about the commercial game.

The original session has two controller measurements:

- Structured observation, which receives lane definitions inside the reveal horizon.
- A frame reader, which classifies the painted board and is tested in `test/vision.test.ts`. It is not a claim about reading the commercial game.
