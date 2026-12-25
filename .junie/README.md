# .junie — placeholder, read before citing

This folder exists so the repository is ready for a real JetBrains Junie
workflow. **Junie has not been used on this project yet.** Nothing in this
folder should be presented as evidence of JetBrains tool usage until the
steps below have actually happened.

## Why it is only a placeholder

Building the game did not require an account. Using Junie CLI / JetBrains
Air does: it needs the hackathon trial code and a JetBrains sign-in, which
are human account steps handled separately by the entrant. Rather than fake
configuration files or invent a session log, this README records the plan
and the exact point where real usage will be documented.

## TODO — real Junie session checklist

1. [ ] Register for the hackathon and claim the JetBrains trial code.
2. [ ] Sign in to JetBrains / Junie CLI with the entrant's account.
3. [ ] Open this repository in JetBrains Air (or run Junie CLI in the repo
       root) so the tool creates its own real configuration here.
4. [ ] Run at least one substantive task, e.g.:
       “Review `index.html` game logic for booth robustness (long idle
       attract mode, rapid clicking, storage blocked). Propose the smallest
       improvement and explain it before editing.”
5. [ ] Apply or reject the suggestion based on evidence; re-run
       `node tests/game-logic.test.js` and
       `node tests/browser-smoke.test.js` either way.
6. [ ] Replace this placeholder with the real `.junie` configuration the
       tool generated, and update `AI_SHOWCASE.md` with the actual prompts,
       outputs, and decision. Keep screenshots/logs if available.
7. [ ] If the session cannot happen before submission, say so honestly in
       the Devpost “JetBrains tools” section instead of implying usage.

## Guidelines for the future session

- Keep the game a single self-contained `index.html` with no external
  assets or network dependencies (booth reliability requirement).
- Keep core logic DOM-free and covered by the Node tests; any change must
  keep both test files green.
- Original name/art only; no organizer, sponsor, or game trademarks.
- Round length stays 60 seconds; one-button input only.
