# .junie — Junie CLI session record

Junie CLI 26.12.2 was run in this repository on 2026-12-25 (hackathon
All Products Pack + AI Ultimate codes) as a second reviewer for booth
robustness. It found and fixed a blocked-`localStorage` crash, added a
regression test, and documented remaining risks.

- Session note: `session-2026-12-25.md`
- Full story: `../AI_SHOWCASE.md` (JetBrains tooling section)

Guidelines for future sessions: keep the game a single self-contained
`index.html`, no external assets; round stays 60 seconds, one-button
input; any change must keep `node tests/game-logic.test.js` and
`node tests/browser-smoke.test.js` green.
