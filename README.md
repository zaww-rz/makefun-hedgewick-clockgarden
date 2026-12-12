# Hedgewick Clockgarden — a maze that turns

[![CI](https://github.com/zaww-rz/makefun-hedgewick-clockgarden/actions/workflows/verify.yml/badge.svg)](https://github.com/zaww-rz/makefun-hedgewick-clockgarden/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zaww-rz/makefun-hedgewick-clockgarden/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zaww-rz/makefun-hedgewick-clockgarden/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A hedge-maze game whose gates turn every 12 seconds. You are the gardener:
find **3 golden sunseeds** hidden in dead ends to open the **EXIT** gate,
while a fox hunts you by the shortest path. Your **map fills in as you
explore**, every run is **timed and step-counted**, and a wrong turn costs —
the fox takes a heart, the clock takes your bonus.

Entry for the make.fun bounty: https://make.fun/bounty/best-maze-game-20261212-1200

## How to play

- **Arrows / WASD** move (smooth tile walking) · **Click** a path to walk there
- **Shift** sprint (stamina) · **C** drop a chalk mark · **M** mute · **R** restart
- Hedge gates come in two sets that swap every 12 s — watch the countdown bar.
  A gate turn changes your route; it never deletes it (proven at generation).
- 5 seasonal gardens (Spring → First Frost), each bigger with a faster fox,
  then endless deeper gardens. Clear level 5 to escape.

## Run it

Static files, no build step, no dependencies, no network requests:

```bash
node serve.ts        # then open http://localhost:8080
node test.mjs        # 837 logic checks: solvability, gates, fox, full run
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in + dossier.json
```

## How it is built

- `game/src/maze.js` — Growing Tree generation + braiding (loops, so a chase
  always has an escape), BFS distances/paths. Exit and sunseeds are placed by
  *walking* distance, and gate placement is accepted only if the exit and
  every seed stay reachable with that gate set shut.
- `game/src/world.js` — run rules: levels, seeds, turning gates, fox AI
  (shortest-path hunt), hearts, score, timer, steps, explored map.
- `game/src/render.js` — canvas drawing; maze, EXIT, filling map, timer and
  steps are all readable at a glance.
- `game/src/input.js`, `audio.js`, `shots.js`, `main.js` — keyboard/mouse,
  procedural WebAudio, deterministic screenshot scenes, fixed-timestep loop.
- `main.ts` hands the game in with the vendored `vendor/makefun-game.ts`,
  unchanged from the bounty kit. Screenshots are real browser renders
  (`shots.json`, captured by `capture.py` with Playwright: 0 console errors,
  state-progression assertions via a read-only `window.__gameState` hook).

## License

MIT — see [LICENSE](LICENSE).
