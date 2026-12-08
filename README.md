[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/durov001/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/durov001/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# SUNDOWN SEVENS — Golden Hour Combos: a 7v7 sunset soccer match, 150 seconds, 4 clubs, 72 players, 10 formations, 7 pass types, 40 scenarios, 12 drills, 650 commentary lines

An entry for the [make.fun competition "Make the best soccer game"](https://make.fun/c/best-soccer-game-20261207-1600) (best-soccer-game-20261207-1600).

SUNDOWN SEVENS is a fast, tactical 7-versus-7 arcade soccer game played in a coastal stadium at golden hour. You are Sunset Athletic — coral orange and deep navy, technical passing and quick combinations — at home in Sunset Coast Stadium against Dusk City FC, electric violet and charcoal, aggressive pressing and rapid counters. The sun sinks toward the mountains as the match goes on, the floodlights brighten, and the whole game is decided in 150 seconds: two 70-second halves with a short half-time break.

## The signature mechanic: Golden Hour Combos

Smart attacking football builds a combo meter (0–100 points, five stages: Starting Build-Up, Rhythm, Breaking Lines, Golden Hour Attack, Perfect Combination). A short accurate pass earns points; a pass into open space, a progressive pass, or a line-breaking pass earns more; a first-time pass earns a bonus. Each stage sharpens your shot by +4% (up to +20% at stage 5) and makes teammates run earlier — but a stage-5 shot from distance is still saveable, and the combo is never an auto-goal. The system cannot be farmed: passes between the same two players within 3 seconds score half points, the same pair three times in a row scores nothing, and sideways or backwards passes in your own half cap at +2. Lose possession and the combo resets to zero; an interception, a ball out of play, or a poor shot costs points too.

## How to play

Open `game/index.html` in a browser and click to kick off (or press Enter).

| Input | Action |
|---|---|
| Move (WASD / arrow keys) | Steer the controlled player |
| J or left mouse button | Pass to the best teammate near your aim |
| L | Through pass to the furthest-forward teammate |
| K (hold, release) or right mouse button (hold, release) | Shoot — hold to charge, release to shoot |
| E | Tackle / press to win the ball back |
| Q / Tab | Switch controlled player |
| Shift | Sprint (drains stamina, recovers when you stop) |
| Esc | Pause |
| M | Mute / unmute sound |
| R | Restart the match |

The combo meter sits under the scoreboard, with the current stage name and points. The bottom control bar shows the combo, the pass target and type, balls won back, the live shot quality, and stamina. Every shot carries a tag with its real speed and height ("SHOT 94 km/h · ROSE TO 1.8 m"). Goals show a banner naming the scorer, the minute, the combo stage, the pass count, and the sharpness bonus. At full time you get the final score, the winner, paired stat bars (possession, shots, passes, longest combo, tackles, saves), the goals and the moves that made them, Player of the Match, and the Sunset League table updated with your result.

## What is in the game

- **4 Sunset League clubs** (Sunset Athletic, Dusk City FC, Harbour Rovers, Coral United), each with an 18-player squad — **72 players** in total, every one a real data record with a name, number, position, and ratings.
- **10 formations**, all selectable in team setup and all used by AI clubs, each a real set of position anchors.
- **7 pass types**, each a distinct pass behaviour with its own speed, arc, and targeting, named live in the control bar.
- **40 scenarios**: named, playable match situations — trailing, leading, level, cup ties, derbies, title deciders — each starting from a real late-game scoreline and clock.
- **12 drills**: named, playable training objectives, from the ten-pass combo to the full-match sim.
- **650 commentary lines**: a generated pool of exactly 650 distinct lines across 13 match moods, rotating through the ticker during play.
- A 150-second match with two halves, a half-time break, team intro, kick-offs, goals, and a full-time results screen.
- Procedural WebAudio sounds (whistle, kick, pass, tackle, save, goal) — no audio files, no network, playable with sound off.

## Files in this repo

`main.ts` is the entry program: given an output directory (the `MAKEFUN_OUTPUT_DIR` environment variable, falling back to `/output`), it copies `game/` and `screenshots/` there and writes `dossier.json` using `buildDossier` from the bundled library. It needs Node 22 or newer, nothing to install, and no network.

The game lives in `game/` — `index.html` at the root and the sources under `game/src/`. `screenshots/` holds the four dossier renders, the first file by name being the cover. `vendor/makefun-game.ts` is make.fun's browser game library, shipped unchanged from the competition kit. The project is MIT-licensed; see `LICENSE`.

To build the dossier locally:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

That writes `out/dossier.json` alongside copies of `game/` and `screenshots/`.
