# Dependencies

Runtime dependencies: none. The session, the planner, the painter, and the verifier are project code.

Development:

| Package | Version | Role | License |
| --- | --- | --- | --- |
| typescript | 5.9.3 | Typecheck and emit | Apache-2.0 |
| @types/node | 24.10.1 | Types for the Node standard library | MIT |

Node.js 24 is required. The process uses the standard library for files, hashes, tests, and the static server. Graphviz `dot` renders `docs/diagrams` and is not imported by the game.
