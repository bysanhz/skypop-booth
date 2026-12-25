# SkyPop Booth

**SkyPop Booth** is a one-button, 60-second HTML5 Canvas reaction and aim game designed for an event booth. Sky orbs drift across a bright sky; click or tap them to pop them, build a combo, and chase the local leaderboard. Golden orbs are worth more, and black bomb orbs (from 15 seconds in) cost 300 points and break your combo if you pop one — let them drift past. There is no tutorial to read and no account to create: one click starts, one click restarts.

## Play

Open `index.html` in any modern browser, or serve the folder with any static file server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

The game is a single self-contained HTML file. It has **no external assets, fonts, libraries, or network dependencies**, so it keeps running on a booth machine even if the venue Wi-Fi does not.

## How it works

1. **Attract mode** — when nobody is playing, orbs drift behind a pulsing “CLICK TO PLAY” panel, so the booth screen is never blank or confusing.
2. **One click starts** — the first targets are already on screen; the 60-second timer and HUD appear immediately.
3. **Pop and combo** — each hit scores 100 points plus a centre-accuracy bonus and a growing combo bonus. Golden orbs score 300 base points. A miss resets the combo.
4. **Dodge the bombs** — from 15 seconds in, black bomb orbs with a lit fuse start drifting through (growing to about 15% of spawns by the end). Popping one costs 300 points (never below zero), breaks the combo, and shakes the screen; letting it float past costs nothing.
5. **Difficulty ramps** — over the minute, targets spawn faster, move faster, shrink, and more can be on screen at once.
6. **Score screen** — final score, pops, accuracy, and best combo, plus the local top scores.
7. **Clean reset** — one click on the score screen starts a fresh round for the next player; a “Reset booth” button returns to attract mode at any time.

## Booth-friendly details

- **Round length:** exactly 60 seconds (well under a 3-minute booth slot).
- **Controls:** mouse click or touch tap only; Space/Enter also starts, `M` toggles sound.
- **Local leaderboard:** top 10 scores in `localStorage` (`skypop.leaderboard.v1`), shown on the score screen. Storage failures are handled gracefully — the game never stops because storage is blocked.
- **Synthesized sound:** all effects are generated with the Web Audio API; no audio files. Sound can be muted from the bar under the game.
- **Original art:** every visual is drawn in Canvas code (sky, sun, clouds, hills, orbs, particles). No third-party or trademarked assets.
- **Responsive:** the 960×540 play field scales to the available width while keeping pointer coordinates exact.

## Project structure

```text
.
├── index.html                  # the complete game (logic + rendering + sound)
├── tests/
│   ├── game-logic.test.js      # scoring / timer / reset / leaderboard tests
│   └── browser-smoke.test.js   # DOM-stub smoke test: load → play → finish → restart
├── AI_SHOWCASE.md              # honest AI-workflow write-up for the bonus award
├── DEVPOST_SUBMISSION.md       # submission copy draft (not part of the game)
├── .junie/README.md            # JetBrains Junie setup notes / TODO
└── LICENSE                     # MIT
```

The pure game-state functions inside `index.html` are deliberately DOM-free. The Node tests extract and execute that exact embedded script, so the tested code and the shipped code cannot drift apart.

## Tests

Requires Node.js (no packages to install):

```bash
node tests/game-logic.test.js
node tests/browser-smoke.test.js
```

Current results (2026-12-25, Node v24.22.1):

```text
browser smoke test passed: load → attract → play → hit → finish → leaderboard → restart → reset; blocked storage
11 tests passed
```

The smoke test executes both scripts from `index.html` against a small DOM/Canvas stub, simulates pointer input, plays a full 60-second round, verifies the leaderboard write, and restarts. A static-serve check (`python3 -m http.server` + `curl`) returned HTTP 200 with a byte-identical file.

## Built with

- HTML5 Canvas + vanilla JavaScript (no framework)
- Web Audio API for synthesized effects
- `localStorage` for the local leaderboard
- Node.js built-in test assertions (no test framework dependency)

JetBrains tooling status is documented honestly in [`.junie/README.md`](.junie/README.md) and [`AI_SHOWCASE.md`](AI_SHOWCASE.md): the Junie/Air workflow step is planned and tracked as a TODO until trial access and login are in place; nothing in this repository claims tool usage that has not happened yet.

## License

MIT — see [LICENSE](LICENSE).
