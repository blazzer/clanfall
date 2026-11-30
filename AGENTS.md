# Agent rules (Cursor / Claude Code)

Read `SPEC.md` before any work. It is the source of truth; if code and spec disagree, stop and ask.
Then read `docs/DESIGN-NOTES.md`: decisions from real player feedback, the vocabulary and picker design, and the planned faction-attack mechanic.

## Working mode
- Work on **one milestone at a time** (SPEC §9). Start each session by stating which milestone you are on
  and its acceptance criteria. Do not start the next milestone without being told.
- Write tests first for `engine/` and `pipeline/validate.ts`. A milestone is done only when `npm test`,
  `npm run typecheck`, and `npm run lint` all pass. Paste the command output as evidence.
- Commit at the end of each milestone with a message `M<n>: <summary>`.

## Hard rules
- `engine/` imports nothing from `game/`, `pipeline/`, the DOM, or Node APIs. No `Math.random`, `Date`,
  `performance`, or iteration over object keys where order affects results (sort keys first).
- Engine functions are pure: they return new state and never mutate inputs. Add a test that deep-freezes
  inputs.
- The game makes **zero network requests** at runtime. No CDNs, no web fonts from Google; self-host fonts.
- Conditions are data (SPEC §3). Never add a string-expression DSL or `eval`/`Function`.
- Do not hand-edit files in `episodes/approved/` except to fix `review` metadata. Content changes go through
  the validator.
- Do not loosen balance thresholds to make an episode pass. Fix the episode, or report that it can't pass
  and why.
- Never put real country, leader, ethnic, or religious names into in-world text (cards, choices, endings,
  faction names). They belong only in `reveal`.
- Keep dependencies minimal: vite, typescript, zod, vitest, tsx, eslint, prettier, and `@anthropic-ai/sdk` for the
  autopilot only (never imported by `engine/` or `game/`). Ask before adding others.
- The published game makes no network requests; API keys live only in `.env` on the operator's machine, never in
  CI, never in `dist/`.

## When generating episodes (M5+)
Follow `pipeline/prompts/brief.md` then `pipeline/prompts/allegorize.md`. Use only facts from
`pipeline/grounding/<topic>/`. Run the validator after every edit; stop after 4 failed repair rounds and
report the remaining errors.

## When art is needed (after validate / on new approved episode)
Follow SPEC §13 and `tools/art/README.md`: art-direction → `artkit plan` → `artkit generate` (Gemini Nano
Banana via `GEMINI_API_KEY` in `.env`) → `artkit process` → human review → `artkit approve`. Do not call
Gemini from the browser game. Smoke test: `python tools/art/nano_banana_smoke.py`.
Automatic generation of whole episodes: SPEC §17 (`npm run episode -- <topic>`); it stops at human gates and
never approves anything.

## Cast visuals (SPEC §12.3) — non-negotiable in UI work
Every companion keeps a **portrait + in-world name** on screen for the whole episode (roster strip + card
header when they speak). Trust / fallen / turned status updates **only after** the choice/event that caused
it — never foreshadow.
