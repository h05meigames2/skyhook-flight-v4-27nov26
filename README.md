# SKYHOOK — Aurora Fjord Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/h05meigames2/skyhook-flight-v4-27nov26/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/h05meigames2/skyhook-flight-v4-27nov26/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A complete 3D flight game for the [best-flight-game-20261126-0057 bounty](https://make.fun/bounty/best-flight-game-20261126-0057) — dawn patrol over an arctic fjord, under a burning aurora.

## The game

You are the bush pilot of Skjervøy, a little lit town at the head of a fjord. One sortie, three contracts, one fuel gauge:

1. **Ring Run** — thread 5 glowing aurora rings down the fjord. Chain them fast to build your combo.
2. **Supply Drop** — the island clinic needs its crate. Fly low and slow over the red-cross pad and press **SPACE**; the crate parachutes down and scores on accuracy.
3. **Rescue Landing** — bring her home onto lit runway 27 before the fuel runs out. A greased landing pays up to +200.

Then the next sortie starts with stronger gusts. Fuel burns with throttle; hard landings and rough ground bend the hull; landing on the runway refuels and patches you up. Ditch in the fjord and the floats save you — once.

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down (mouse wheel works too) |
| Arrow keys | Pitch and bank (drag the mouse to bank) |
| F | Flaps down / up |
| G | Gear down / up |
| SPACE | Drop the clinic crate |
| P | Pause · R restart · M mute |

The HUD shows altitude, speed, heading compass, fuel, hull, a live wind arrow and speed, throttle, cargo, and the distance to your current target.

## Tech

- Three.js (vendored minified build under `game/vendor/`) — procedural fjord terrain, aurora shader ribbons, lighthouse beam, lit town, water glitter.
- All sounds synthesized with WebAudio — engine, wind, ring chimes, drop whistle, touchdown thud. No audio files.
- Static files only, no network requests. Open `game/index.html` from any static server, e.g. `node serve.ts` then http://localhost:8080.
- Screenshots in `screenshots/` are real renders of this game's own code (`?shot=1..4` stages the four cover moments).

## Layout

- `game/index.html` — page, HUD, overlays
- `game/style.css` — HUD and overlay styling
- `game/src/config.js` — tuning + the fjord height function
- `game/src/world.js` — sky, aurora, terrain, water, town, runway, lighthouse, clinic
- `game/src/aircraft.js` — plane model + flight model
- `game/src/missions.js` — the three-contract loop + scoring
- `game/src/hud.js` — DOM readouts, compass, banners
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/main.js` — renderer, chase camera, input, game loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`)

MIT licensed. Built for the make.fun best flight game bounty.
