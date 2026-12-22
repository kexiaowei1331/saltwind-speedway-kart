# Saltwind Speedway

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kexiaowei1331/saltwind-speedway-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kexiaowei1331/saltwind-speedway-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A seaside kart racer built for the make.fun "Make the best kart racer
game" bounty. Sunset over the harbour, five rival karts on the grid,
three laps of sea-wall straights, lighthouse climbs and one very
tight Gullwing Bend. Drift the bends to charge a boost, grab the
glowing item boxes, and cross the chequered line first.

## The race

- **Grid start** under the Saltwind gantry with countdown lights —
  you start sixth, the rivals ahead of you.
- **Three laps**, live lap counter, position, race clock and best
  lap, plus a progress rail showing every kart on its way home.
- **Drifting**: hold Shift through a bend; sparks turn gold when the
  drift boost is charged, release to fire it.
- **Item boxes** in rows of three: Turbo, Shield, Oil (drop it for
  the kart behind — rivals spin on it too) and the rare Star.
- **Hazards**: oil slicks on two apexes, sand that bogs you down,
  rival karts that defend their line. Gentle rubber-banding keeps
  the pack honest without deciding the race for you.
- **Finish standings** with gaps, race time and best lap.

## Play

Open `game/index.html` in a desktop browser — or `node serve.ts`
and visit http://localhost:8080. No network, no build step, no
assets: the circuit, karts, palms, ferry and lighthouse are drawn
procedurally on canvas, and every sound (engine, countdown, pickup,
boost, fanfare) is synthesized with WebAudio.

- `↑`/`W` accelerate · `↓`/`S` brake · `←`/`→` steer
- `Shift` drift · `Space` use item · `P` pause · `R` restart · `M` mute
- Mouse: click to start, hold to accelerate and steer
- Screenshot states: `?shot=cover`, `?shot=race`, `?shot=drift`, `?shot=finish`

## Layout

- `main.ts` — Node 22, standard library only; copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun kit library, unmodified
- `game/index.html` + `game/style.css` — the arcade-cabinet shell
- `game/src/track.js` — the circuit: segments, curves, items, rivals
- `game/src/render.js` — pseudo-3D road, sky, sprites and karts
- `game/src/hud.js` — lap/position/item/speedometer and overlays
- `game/src/audio.js` — synthesized sound, no audio files
- `game/src/main.js` — driving, drifting, items, AI, laps, finish
- `screenshots/` — 1280×720 screenshots, first by name is the cover

MIT licensed.
