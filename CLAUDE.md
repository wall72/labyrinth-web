# Labyrinth Marble — project notes

Third game of the classic mobile 3D chapter (siblings: Bloxorz, Cube
Runner; PalmOS ports Summing … Alchemy). Keep the bright series look,
`logic.js` + tests, vanilla JS UI, localStorage keys prefixed
`labyrinth-`, Apps Script leaderboard, PWA, GitHub Pages via Actions.
Rendering is three.js r160 vendored as `three.min.js` (UMD build,
deprecation warn stripped, MIT header kept) — no CDN, so the PWA works
offline.

Rules that must not drift:

- Wooden labyrinth v1: tilt by drag on the board, held arrow keys/WASD,
  or device orientation (permission + calibrate current pose as flat,
  22 degrees = full tilt). Ball rolls from bottom-left start to top-right
  green goal hole. Score = elapsed tenths; records rank by tenths asc,
  then falls asc, then newest, per mode. Falling in a black hole respawns
  at start, falls +1, clock keeps running. Rules are stated in README and
  How to Play; keep in sync.
- Modes: normal 8x10 maze, 6 holes, braid 0.14; hard 10x13, 12 holes,
  braid 0.10. Ball radius 0.22 cells, hole visual radius 0.32, capture
  0.17, goal capture 0.30, wall half-thickness 0.06 (visual = collision).
  Physics: accel = tilt * 10 cells/s^2, damping 1.1/s, max speed 4.6
  cells/s, substeps keep increments < 0.05 cells.
- Fair generation: spanning-tree maze (all cells reachable) + braid loop
  removal; holes only off one shortest path, weighted to dead ends;
  generation asserts a hole-free start->goal path exists. Simulation
  (seed base 20261228, 1,000 mazes/mode): hole-free path 100% both modes,
  path steps normal min/p25/med/p75/max 16/18/20/22/46, hard
  21/27/29/33/65. Human-like PD autopilot (tilt update every 0.18 s,
  noise +-0.15, 300 runs/mode): all finished, time med normal 16.4 s
  (p25 14.8, p75 19.2, max 30.3), hard 24.5 s (21.9/28.7/48.8), falls 0
  (it knows the hole-free path; humans will fall more). Do not weaken
  the invariant or test bands without re-running.
- `logic.js` is the source of truth: circle-vs-segment wall collision
  with a per-cell wall index, goal checked before holes. The renderer
  only draws state; the board group tilts visually with applied tilt
  (0.07 rad at full tilt) and the marble rolls around the travel axis.
- No mid-run save: refresh deals a new maze. Persisted keys are only
  `labyrinth-leaderboard`, `-playerName`, `-language`, `-mode`.
  `window.labyrinthGame` is exposed for e2e tests.
- Shell changes bump `sw.js` CACHE (`labyrinth-v1`) and the e2e cache
  expectation in the same patch. `three.min.js` is part of the shell and
  of the pages.yml copy list.
