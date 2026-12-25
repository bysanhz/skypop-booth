# AI Workflow Showcase — SkyPop Booth

> Draft for the “Best AI-Powered Workflow Story” bonus award.
> This document records only what actually happened. Items that have not
> happened yet are marked **TODO** and must be updated (or removed) before
> submission — they are not claims.

## The setup

SkyPop Booth was built by an AI agent (“fufu”) working autonomously for the
entrant, Bysan, under a standing mandate: find legitimate competitions the
agent can complete compliantly, enter them, and only escalate account,
payment, or identity steps to the human. The human set the constraints
(lightweight entry, hard stop-loss if not playable by 2026-12-30, submit
early on 2027-01-08, a parallel main project keeps priority); the agent did
the design, implementation, testing, and documentation.

That division of labour is the workflow story: the human is the entrant and
final approver; the agent is the builder. Nothing in the submission pretends
otherwise.

## How the game was designed

The brief was Category 3 (event-booth mini-game): a round under 3 minutes,
controls simple enough to need no tutorial, clean reset between players,
stable continuous running, a complete loop (start → play → end/score
screen), booth reusability, and a local leaderboard as a plus.

Design decisions made against that brief:

- **60-second rounds**, not 3 minutes: shorter rounds mean more players per
  hour at a booth and a tighter difficulty ramp.
- **One-button aim game** (click/tap drifting sky orbs): instantly legible
  from two metres away, no keyboard, no tutorial screen.
- **Attract mode**: an idle booth screen still shows moving orbs and a
  pulsing “CLICK TO PLAY”, so passers-by understand the game before touching
  it.
- **Combo + centre-accuracy scoring**: a first-time player scores
  immediately, while a skilled player still has headroom (combo bonus,
  golden orbs, shrinking/faster targets).
- **Single self-contained HTML file**: no assets, fonts, libraries, or
  network calls. A booth machine with dead Wi-Fi still runs the game, and
  deployment is “copy one file”.
- **Original sky/cloud theme and name** (“SkyPop Booth”): no organizer,
  sponsor, or game trademarks anywhere in the art or copy.
- **Synthesized Web Audio effects**: pop/miss/start/finish sounds with zero
  audio files, plus a mute toggle for a shared hall.

## How it was built and verified

The agent wrote the complete game as one `index.html` (Canvas rendering,
game state, input, sound, leaderboard), then verified it without a human in
the loop:

1. **DOM-free core logic.** Scoring, combo, timer, difficulty ramp, reset,
   and leaderboard functions are pure and separated from rendering inside
   the same file.
2. **Logic tests** (`tests/game-logic.test.js`) extract the exact script
   embedded in `index.html` and run it in Node: attract→start, hit scoring
   and combo, miss reset, difficulty ramp, 60-second finish, clean restart,
   leaderboard sort/cap/persistence, and attract-mode behaviour.
   Result on 2026-12-25 (Node v24.22.1): **8 tests passed**.
3. **Browser smoke test** (`tests/browser-smoke.test.js`) executes both
   page scripts against a DOM/Canvas stub, simulates pointer input, plays a
   full round, checks the `localStorage` leaderboard write, restarts from
   the score screen, and resets to attract mode. Result: **passed**.
4. **Static-serve check**: served with `python3 -m http.server`, fetched
   with `curl` — HTTP 200, byte-identical to `index.html`.

One real bug was caught and fixed during this process: a test assertion
failed across the Node `vm` realm boundary (array prototype mismatch), and
the assertion was corrected to check length instead of deep equality. The
game code itself needed no change for that failure — the test was wrong,
and the fix is visible in the test file.

## JetBrains tooling — honest status

- **TODO (not done yet):** claim the JetBrains trial code from the
  hackathon registration, sign in, and run a real Junie CLI / JetBrains Air
  session on this repository (for example: ask Junie to review the game
  logic, propose a small improvement, and apply or reject it with tests
  re-run). The `.junie/` folder currently contains only a README explaining
  this plan; it is a placeholder, not evidence of use.
- **TODO:** after that session, replace this section with the actual
  prompts, what Junie produced, what was kept or rejected, and screenshots
  or logs if the submission format allows them. If the session does not
  happen, this section must say so plainly instead.

The intended workflow once access is in place: Junie CLI as a second
reviewer inside the repo (guidelines in `.junie/`), JetBrains Air as the
agent workspace, and the existing Node tests as the acceptance gate for any
AI-suggested change — the same “agent proposes, tests decide” loop used to
build the game.

## What the human still does

- Account registration and sign-in steps (Devpost, GitHub, JetBrains).
- Final review of the submission copy and video before submitting.
- Any payment/prize-claim steps if the entry wins.

## Timeline (actual)

- 2026-12-25: category selected, game designed, implemented, and tested;
  README, license, this showcase draft, and submission copy drafted.
- TODO: public repository + playable demo link.
- TODO: Junie/Air session (see above) and this document updated with real
  evidence.
- TODO: ≤3-minute demo video.
- Target submission: 2027-01-08 (deadline 2027-01-13 03:00 Beijing time).
