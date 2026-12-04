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
- **M** — mute, **Esc** — pause, **R** — fly again

Fuel is the decision: thrust burns it, Aurelia Prime refills it, and the ice world Vesk-9 carries frozen water worth +30 fuel. Surveying every world and site pays 600 ore; the goal is 700, so the belt must be mined too. The clock is 4:00.

## Screenshots

The four shots in screenshots/ are real renders of the game itself, staged by playing its own rules forward with `?shot=` (`1-survey` the cover at Kharon, `2-scan` a pulse mid-expansion, `3-discovery` a late survey at the crystal cache, `4-complete` a full scenic mission won in 2:07).

## The sector

Five worlds, each its own colour and payoff: Aurelia Prime (home, refuel), Kharon (ringed gas giant, +150 ore), Vesk-9 (ice, +75 ore +30 fuel), Pyra (lava, +110 ore), Thalea (jungle, +85 ore). Three hidden sites wait for a scan pulse. The whole sector fits one 1280×720 frame, with the Discovery Log at the right.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
