# best-space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tqn-99/best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tqn-99/best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Starfall Survey — a surveyor in the Vela Drift. Fly a survey ship through a vivid violet nebula sector, scan for hidden sites, survey five worlds and three lost places, mine the asteroid belt, and bring home 700 ore before the mission window closes.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network — the game is static files under game/.

## How to play

- **WASD / Arrows** — thrust (real inertia: velocity persists, so drift is the physics)
- **Space** — scan pulse: reveals hidden sites (a derelict, a void signal, a crystal cache)
- **F** — survey a world or a revealed site (hold 3 s)
- **Shift** — brake
- **Click** — set a nav target (a guide line shows the way and the distance)
- **Mouse wheel / Z / X** — zoom the camera in and out (the view follows the ship); **C** — reset to the full sector
- **M** — mute, **Esc** — pause, **R** — fly again

Fuel is the decision: thrust burns it, Aurelia Prime refills it, and the ice world Vesk-9 carries frozen water worth +30 fuel. Surveying every world and site pays 600 ore; the goal is 700, so the belt must be mined too. The clock is 4:00.

## Screenshots

The four shots in screenshots/ are real renders of the game itself. Shots 1–3 were re-staged for R3 by driving the game with real keyboard input (`hidden_files/space-game-v2/r3-driver2.mjs`): `1-survey` the cover — a scan pulse ringing the ship beside Kharon the moment its survey completes, banner "DISCOVERED: KHARON" up (ore 305, survey 3/8, fuel 95, hull 100, clean log); `2-scan` a mid-game pulse on the approach to Vesk-9 (ore 354, survey 3/8, fuel 87, hull 100); `3-discovery` a late survey at Vesk-9 (ore 414, survey 6/8, fuel 100, hull 100, banner "DISCOVERED: VESK-9"). `4-complete` (R2) a full mission won in 3:01 with hull 100 (ore 747/700, survey 8/8). R3 also strengthened the ship's trail (render.js: opacity 0.35 → 0.6, width 2 → 3) so thrust/drift reads in live play.

R3+ (zoom amendment, same driver + real Z-key zoom, `hidden_files/space-game-v2/r3plus-driver.mjs`): the game now has a follow camera — mouse wheel / Z / X zooms (1×–3×, ×1.25 per step), C resets to the full sector; click-to-navigate targets are converted to world coordinates under zoom, and the discovery-log rail is opaque so bright world content cannot bleed through it at zoom. The cover is staged zoomed 1.56× and shot 2 at 1.25×, so the ship reads as a ship instead of a dot (contact-sheet 5-second test: R3+ beats R3-A). Shot 3 is kept from R3-A: zooming it pulled Kharon's label into the "DISCOVERED: VESK-9" banner. Details: `hidden_files/space-game/r3-package.md` (§6).

## The sector

Five worlds, each its own colour and payoff: Aurelia Prime (home, refuel), Kharon (ringed gas giant, +150 ore), Vesk-9 (ice, +75 ore +30 fuel), Pyra (lava, +110 ore), Thalea (jungle, +85 ore). Three hidden sites wait for a scan pulse. The whole sector fits one 1280×720 frame, with the Discovery Log at the right.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
