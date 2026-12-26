# Devpost Submission Draft — SkyPop Booth

> Draft copy for the Cloud9 x JetBrains Hackathon, Category 3 (event-booth
> mini-game). Fields marked **TODO** must be filled with real links/evidence
> before submitting. Target submission date: 2027-01-08.
> Deadline: 2027-01-13 03:00 Beijing time.

## Project name

SkyPop Booth

## Tagline

A one-click, 60-second sky-orb popping game built for event booths — no tutorial, no assets, no Wi-Fi required.

## Category

Category 3 — Event-booth mini-game.

## What it is

SkyPop Booth is a reaction-and-aim game for a booth screen. Colourful sky
orbs drift across a bright sky; the player clicks or taps to pop them.
Every hit builds a combo, centre hits earn an accuracy bonus, and rare
golden orbs are worth triple. A miss breaks the combo. From 15 seconds
in, black bomb orbs with a lit fuse start drifting through — growing to
about 15% of spawns by the end — and popping one costs 300 points and
the combo (letting it float past costs nothing), so aim has to stay
selective, not just fast. As the 60-second round progresses, orbs also
spawn faster, move faster, and shrink, so the last ten seconds feel
completely different from the first ten.

The complete booth loop is built in:

- **Attract mode** when idle: moving orbs behind a pulsing “CLICK TO PLAY”
  panel, so the game explains itself to people walking past.
- **One click to start**, with targets already on screen — no menus, no
  tutorial, no waiting.
- **Score screen** with final score, pops, accuracy, best combo, and the
  local leaderboard.
- **One click to restart** with a completely clean state for the next
  player, plus a “Reset booth” button back to attract mode.
- **Local leaderboard** (top 10 in `localStorage`) so a booth can run a
  day-long high-score chase with zero backend.

## Why it fits a booth

- A round is **60 seconds** — comfortably inside a 3-minute booth slot,
  with time for the next player to step up.
- **One-button input** (mouse or touch) that a first-time player understands
  in seconds and a skilled player can still optimize.
- **Single self-contained HTML file**: no external assets, fonts,
  libraries, or network calls. It runs on any modern browser and keeps
  running if venue Wi-Fi dies. Deployment is copying one file.
- **Original name and art**: everything is drawn in Canvas code; no
  third-party or trademarked material.
- **Synthesized sound** via Web Audio (no audio files), with a mute toggle
  for a shared exhibition hall.

## How we built it (methodology)

The game was built by an AI agent working autonomously for the entrant,
with the human setting constraints and approving account/submission steps.
That workflow is documented honestly in `AI_SHOWCASE.md` in the repository.

Technically:

- **HTML5 Canvas + vanilla JavaScript**, no framework. Rendering, input,
  particles, and HUD are hand-rolled for a 960×540 play field that scales
  responsively while keeping pointer coordinates exact.
- **DOM-free core logic**: scoring, combo, timer, difficulty ramp, reset,
  and leaderboard are pure functions, separated from rendering inside the
  same file.
- **Automated verification**: Node tests extract the exact logic script
  embedded in `index.html` and cover scoring/combo, miss handling,
  difficulty ramp, bomb spawn timing/penalty, the 60-second finish, clean
  restart, and leaderboard persistence (11 tests). A second smoke test executes the full page against
  a DOM/Canvas stub, simulates pointer play through a complete round, and
  checks the leaderboard write and restart. Both pass; a static-serve check
  returned HTTP 200 with a byte-identical file.
- **Graceful degradation**: blocked `localStorage`, missing Web Audio, or
  rapid clicking never stop the game — important for an unattended booth.

## JetBrains tools used

JetBrains Junie CLI (26.12.2), with the hackathon All Products Pack +
AI Ultimate codes, was used as a second reviewer on the finished game.
Junie reviewed `index.html` for booth robustness (idle attract mode,
rapid clicking, blocked localStorage, tab visibility, restart
cleanliness), found a real bug — accessing `localStorage` itself can
throw in blocked-storage browsers and break startup/finish — applied
the smallest fix (obtain storage once in try/catch, in-memory
leaderboard fallback), and added a regression test. Both test suites
pass after the change. Session note: `.junie/session-2026-12-25.md`;
full story in `AI_SHOWCASE.md`.

## Bonus award: Best AI-Powered Workflow Story

AI showcase: https://github.com/bysanhz/skypop-booth/blob/main/AI_SHOWCASE.md

Short version: an AI agent found the competition, assessed it against a
“can complete autonomously and compliantly” mandate, designed and built
the game, wrote and ran its tests, and drafted this submission; the human
entrant handles registration, sign-in, final review, and any prize claim.
The showcase document records the real process, including a test bug that
was caught and fixed, and marks every not-yet-done step as TODO.

## Links

- Playable demo: https://bysanhz.github.io/skypop-booth/
- Public source repository: https://github.com/bysanhz/skypop-booth (MIT license in repo root)
- Demo video (≤3 minutes, no on-camera presenter required): https://youtu.be/N_yieH7DGB0
  (NOTE: this upload is still the pre-bomb render; a re-render showing
  bombs exists locally as `video/skypop-booth-demo.mp4` and replaces it
  only after review — YouTube/Devpost are unchanged until then.)
- AI showcase: https://github.com/bysanhz/skypop-booth/blob/main/AI_SHOWCASE.md

## Demo video (82 seconds, re-rendered 2026-12-25 with bombs)

File: `video/skypop-booth-demo.mp4` (960×540, 30 fps, H.264 + AAC,
English captions burned in, game sound synthesized from the game's own
Web Audio tones). **Status: local file only, ready for review.** The
current upload https://youtu.be/N_yieH7DGB0 is still the earlier
pre-bomb render; YouTube and Devpost keep showing that version until
the re-render is approved and swapped in.

How it was made, honestly: this environment has no headless browser,
so the video is an **offline render of the real game code**, not a
screen recording. `tools/record-demo.js` executes the exact two
scripts from `index.html` against a recording Canvas stub, auto-plays
a full round through the game's own pointer handler (seeded RNG,
deliberate miss included), and `tools/rasterize-demo.py` rasterizes
the recorded draw calls. The auto-player dodges bombs in normal play
and deliberately pops exactly one at 0:48 so the penalty is visible:
score 10,520 with combo ×21 drops to 10,220 with the combo reset
(−300, red flash, screen shake). Final demo score 12,924 (48 pops,
94% accuracy, best combo ×21, 1 bomb); the leaderboard shown is seeded
with three earlier demo scores so the chase is visible. The bomb
mechanic itself was added on 2026-12-25 at the entrant's request, and
this re-render was made the same day so the video matches the playable
demo.

Timeline (matches the burned-in captions):

| Time | On screen | Caption |
| --- | --- | --- |
| 0:00–0:05 | Attract mode, orbs drifting behind CLICK TO PLAY | SkyPop Booth — attract mode: it explains itself to passers-by |
| 0:05 | One click starts the round | One click starts. No tutorial, targets already on screen |
| 0:05–0:24 | Early gameplay, combo building, golden orbs | Pop orbs, build the combo — golden orbs are worth triple |
| 0:23 | Deliberate miss, combo resets | A miss breaks the combo |
| 0:30–0:46 | Mid-round, faster/smaller orbs, bombs drifting through | Orbs spawn faster, move faster, and shrink as time runs down |
| 0:46–0:48 | Black bomb orb drifts into mid-screen | Black bombs drift in from 15s — let them float past |
| 0:48 | Bomb popped: −300, combo ×21 reset, flash + shake | Bomb popped: −300, combo gone, screen shakes |
| 0:52–1:05 | Final seconds at full speed | Last seconds: full speed, combo bonus on every pop |
| 1:05–1:12 | TIME! score screen + local leaderboard | Score screen + local leaderboard (top 10, no backend) |
| 1:12–1:18 | Click restarts, new round scoring from zero | One click = clean reset for the next player |
| 1:18–1:22 | Reset booth back to attract mode | Reset booth returns to attract mode. One HTML file, works offline |

## Screenshots for the Devpost gallery

Rendered from the same recorded frames (`video/`), 960×540 PNG:

1. `screenshot-attract.png` — attract mode / title (gallery lead image)
2. `screenshot-gameplay.png` — early round, HUD and timer bar
3. `screenshot-combo.png` — mid-round combo ×18
4. `screenshot-bomb.png` — black bomb orb on screen just before the pop
5. `screenshot-bomb-hit.png` — just after: −300, combo reset, particles
6. `screenshot-final-seconds.png` — last seconds, red timer
7. `screenshot-score-leaderboard.png` — score screen + leaderboard
   (shows “1 bomb” in the result line)
8. `screenshot-reset-attract.png` — back to attract after reset

Note: screenshots carry the video caption bar. If a caption-free set
is preferred, re-render stills without captions before uploading.

## Deployment (GitHub Pages)

`index.html` has zero external references (verified by grep: no
`http(s)://`, `<link>`, `<img>`, `src=`, `@import`, `url(`, or
`fetch(`), so any static host works. `.github/workflows/pages.yml`
stages just `index.html` (+ `.nojekyll`) and deploys via GitHub
Actions. One-time repo setup: Settings → Pages → Source:
"GitHub Actions". Demo URL: https://bysanhz.github.io/skypop-booth/ (live, HTTP 200 verified).

## Submission checklist

- [x] Devpost registration (bysan_claw, joined 2026-12-25)
- [x] JetBrains trial code claimed; Junie session run and documented
- [x] Public GitHub repository with `LICENSE` in root
- [x] Playable demo link live (GitHub Pages from main branch root)
- [x] Demo video re-rendered with bombs (82 s,
      `video/skypop-booth-demo.mp4`; offline render of the real game
      code — see honesty note above)
- [ ] Replace the YouTube upload with the bomb re-render after review
      (https://youtu.be/N_yieH7DGB0 still shows the pre-bomb version)
- [x] Gallery screenshots rendered (`video/screenshot-*.png`, 8 stills,
      including bomb / bomb-hit frames)
- [x] This copy updated: all TODO links filled, JetBrains section truthful
- [ ] Submit by 2027-01-08 (deadline 2027-01-13 03:00 Beijing time)
