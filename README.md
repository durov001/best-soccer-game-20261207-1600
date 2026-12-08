[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/durov001/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/durov001/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# BEND IT ROUND THE WALL: 5v5 soccer, hold to curve +38° past a 3-man wall; 90:00 clock, 2 halves, stamina-gated shots, crowd reacts to every goal

An entry for the [make.fun competition "Make the best soccer game"](https://make.fun/c/best-soccer-game-20261207-1600) (best-soccer-game-20261207-1600).

BEND IT is a fast, arcade-style soccer game that runs entirely in the browser: bend your shots around the wall, beat the keeper, and chase the top of the table. No install, no server — just open `game/index.html` and play.

## How to play

Open `game/index.html` in a browser. Aim with the mouse or arrow keys, charge your shot, add curve, and score past the goalkeeper before the clock runs out.

## Layout

- `main.ts` — the entry program. It copies `game/` and `screenshots/` into the output directory (`MAKEFUN_OUTPUT_DIR`, or `/output`) and writes `dossier.json` there with `buildDossier` from `vendor/makefun-game.ts`. Runs under Node 22 with no build step and no dependencies beyond the standard library.
- `game/` — the game itself: static files, `index.html` at the root.
- `screenshots/` — renders of the game; the first file by name is the cover.
- `vendor/makefun-game.ts` — make.fun's browser game library, copied unchanged from the competition kit.
- `LICENSE` — MIT.

## Run the entry program

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

It writes `out/dossier.json` (plus copies of `game/` and `screenshots/`).

## License

MIT — see [LICENSE](LICENSE).
