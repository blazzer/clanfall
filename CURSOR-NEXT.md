# Status (local improvements, 2026-11-29)

This file's milestone list (M7a–M15) is partly historical. In the tree now:

- **Done in-tree already (before this pass):** player names, play-flow fixes, briefing/roster/betrayal, procedural portraits, art loader, tutorial + easy + rewind, attacks (Caesar), "Who was who", vocab, mobile CSS.
- **Still open from the original plan:** art approval is a **human** gate (manifests remain `draft`; this pass does not approve them). M13 autopilot is not built. M15 GitHub Pages/CI is not built. Records/export/`npm run replay` is incomplete. Kid-judge not run. 21 episodes still upcoming.
- **This improvements branch** (applied on an isolated copy): first-run directional hints that fade, Easy last-chance, low-meter warnings, richer collapse/retry, stable picker, About/credits, favicon, sound persistence + volume, contrast, mobile sticky meters, and the play-test double-click guard.

The milestone prompts below are kept for reference; do not start them unprompted.

# Next Cursor sessions (v0.4: names, playtest fixes, faces, art, tutorial, autopilot, publish)

Order: **M7a, M7, M7b, M8, M9, M10, M11, M12, M13, M14, M15**. Source of truth: `SPEC.md` §12 (playtest fixes,
§12.3 named roster), §13 (art, incl. §13.5 fixes from real output), §14 (player names), §15 + the tutorial design
doc (v2 APPROVED 2026-11-28), §16 (faces and fun), §17 (autopilot), §18 (publishing).
One session per block. Each ends with `npm test`, `npm run typecheck`, `npm run lint` and `npm run validate` on all
approved episodes, with the output pasted. Commit as `M<n>: <summary>`. Do not start the next block unprompted.

## M7a — Player names (do this first; M7 builds on the per-player storage)
> Read SPEC.md §14, `game/storage.ts`, `game/main.ts`, `game/sprites/font.ts`. Tests first for storage.
> 1. Make `game/storage.ts` player-scoped as in §14 (module-level current player; keys `clanfall:v2:p:<NAME>:…`;
>    players index; sessionStorage for current player and screen). Unit tests: two players, same episode, no
>    leakage; name validation (3-4 chars A-Z0-9, uppercase, trimmed); delete profile removes only that player's keys.
> 2. New "Who is playing?" screen and an arcade-style name entry (four large pixel slots, up/down or type,
>    Enter). Use the existing pixel font. Add "Switch player" to the menu. Delete profile with hold-to-confirm.
> 3. Do not migrate v1 keys. Do not add a PIN or a profanity list.
> Report anything in §14 you could not do.

## M7 — Play-flow bugs (after M7a)
> Read SPEC.md §12.1, §12.6, §12.7 and AGENTS.md. Work only on those items.
> 1. `game/main.ts`: replace the per-render `window.addEventListener("keydown", …)` with one listener
>    registered once, driven by a pure `keyToAction(screen, key)` in `game/input.ts`, with unit tests.
> 2. Remove the Cats/Dogs/Random picker and the dog meter labels. Player is always cats. Keep other
>    factions' seeded species.
> 3. Add Leave/Esc dialog (keep / save and leave / abandon), "Continue (turn x of y)" on picker tiles,
>    "Replace your saved game?" confirmation, and persist the current screen.
> 4. Best score and the "Beat history" badge only for runs that reached the last turn; store collapsed runs
>    flagged `collapsed`.
> 5. SPEC §12.10: enforce `sideOverride.approvedBy` against `operators` in `pipeline/sides-policy.json`.
>    Do not edit any topic's override; report which episodes then fail and stop.
> Add `Ending.collapseMeter`, the engine rule that picks the collapse ending by the meter that hit zero, and the
> validator check that all four collapse endings exist (fixtures only; content is M7b).

## M7b: Collapse endings (content only)
> Write four in-world collapse endings for each approved episode (the cause in plain words, no "a meter hit
> zero"). Do not change any numbers in cards or choices. Re-run the validator.

## M8 — Briefing, roster, betrayal, fall moments
> Read SPEC.md §12.2–§12.5 (especially §12.3 hard UI rule). Tests first for the engine parts.
> 1. Schema: `intro`, `Companion.blurb/canTurn/trust/turnsWhen/onTurn/turnLine/historicallyTurned`,
>    `Effects.trust`, `Condition.trust/turned`. Engine: companion status, trust, turn check after each
>    resolved choice, `state.events`. Determinism and deep-freeze tests must still pass.
> 2. Validator: §12.4 checks, plus `intro` required with the word limits and full coverage of factions and
>    companions.
> 3. UI: briefing screen; **persistent roster strip with portrait + name for every companion for the whole
>    episode**; trust/mood and fallen/turned update only after the choice/FallEvent (no spoilers); fall-moment
>    interstitial; ending screen "Turn N of M", "What happened", and the "Your path vs history" panel (§12.6).
> 4. Merge `episodes/intro-drafts/intro-drafts.json` into the three approved episodes.
> 5. SPEC §16.1–§16.2: `Faction.leader` + `speakerLeader`, leader shown in briefing and next to clan mood;
>    player leader look picked per profile (placeholder looks until M11); hints (icons from `effects`).
>    Write `leader` entries for the three approved episodes' factions (in-world only).
> Use placeholder rectangles for portraits if M9 is not done yet — placeholders must still show the name.

## M9 — Portraits (procedural fallback)
> Read SPEC.md §12.8, §13.3 and `tools/art/render_concepts.py` (`portrait()`, `ROLES_CAT`, `ROLES_DOG`). Port the
> portrait generator (draw at 32×32, display in a 48×48 frame) to TypeScript in `game/sprites/`, keyed by companion id, with the distinct-pelt
> guarantee and the role marks, for companions AND faction leaders. This is the FALLBACK used when no approved generated art exists (M11). Show the
> companion's name on the card. Add a test that no two companions in any approved episode share a pelt, and a
> canvas snapshot test for one cat and one dog. Implement the `alive`, `fallen`, `turned` variants for the
> procedural portraits too, so the fall and betrayal screens work with zero generated art.

## M10 — Rework `caesar-4-ides` so the friend can turn
> Read SPEC.md §12.4 and the episode's current JSON. Make `briar` a `canTurn` companion with
> `historicallyTurned: true`. At least two existing choices lower his trust (taking the crown, stripping the
> watch-cats), one choice restores it at a cost, and `turnsWhen` fires on low trust after turn 3. Add the
> conditional cards: the turned Briar-Friend urging the meeting at turn 9, versus the loyal Briar-Friend
> warning you not to go. "Go to the meeting" ends with the leader falling only if he has turned. Retune the
> numbers (never the thresholds) until the validator passes, then report the before/after sim stats.
> Never mention how the real leader was wounded; "killed by a group of senators" is the limit.

## M11: Art generate fixes, loader, first real art pass
> Read SPEC.md §13 (especially §13.5), §16.1, `tools/art/README.md`, `tools/art/artkit.py`, `tools/art/nano_banana_smoke.py`.
> 1. `artkit.py generate <id> [--only NAME] [--max-images N]`: Gemini Nano Banana, aspect ratio set in the request,
>    one portrait per call on magenta, retry once on aspect failure, max 3 tries per asset. `plan` gains faction
>    leaders and the shared `leaders-cat-1…6`. Portraits 48×48 with the head-and-shoulders crop and tall-figure warning.
>    Make the smoke test use `plan` output. Tests for `process` on fixtures (aspect fail, tall figure, one figure).
> 2. `game/art.ts` per §13.3: approved manifests, per-asset procedural fallback, never fail on missing art; wire key art,
>    den, endings, collapse scenes, companion and leader portraits (alive/fallen/turned), player leader look.
>    Tests: manifest parse, fallback, empty-art run.
> 3. Run `plan → generate → process` for `shared` and `island-standoff` only (cap 40 images total). Paste paths to
>    `out/review.html`. Do not `approve`; Stan does.

## M12: Tutorial and easy mode (design v2 APPROVED)
> Read SPEC.md §15, §16.2 and `docs/superpowers/specs/2026-11-28-tutorial-design.md`. Tests first. Implement
> `difficulty`, one-turn rewind, `tutorial`, `obvious`, `lesson`/`why`, `review.clues`, the `story` reveal and the
> validator checks; create `pipeline/ip-names.txt` (names of characters, clans and places from well-known
> children's animal fiction; one per line) and scan all text and prompts with it; write the tutorial episode; tune constants with the simulator until checks pass. Report
> before/after sim stats and any `ip-names.txt` hits. Do not generate art for it; M13 will.

## M13: Autopilot
> Read SPEC.md §17 and AGENTS.md. Tests first for every deterministic guardrail (topic gate, reveal citation
> check, budget stop, schema retry, cache/resume) using a fake provider; no network in tests.
> 1. `pipeline/llm.ts` `ClaudeProvider` (`@anthropic-ai/sdk`, key from `.env`, model ids and prices in
>    `pipeline/models.json`), `FakeProvider` for tests.
> 2. `ground.ts` writes numbered passages with URL and licence; brief cites passage ids; reveal sentences carry `cite`.
> 3. `pipeline/autopilot.ts` state machine per §17.1, critics per §17.2 layer 7, vision critic per §13.5, ledger per
>    §17.3, `npm run ledger:stats`.
> 4. Dry run on one NEW topic Stan names (with `playerSide` signed), `--max-usd 5`. Stop at the human gates and
>    paste the ledger summary. Then run art for the tutorial episode.

## M14: Reveal quiz, run log, records
> Read SPEC.md §16.3–§16.4 and §14. "Who was who?" matching before the reveal, run records with one-tap fun
> rating, Records screen with export, `npm run replay`. Tests: replay reproduces ending and score for 100 random runs.

## M15: Publish
> Read SPEC.md §18. `git init` is Stan's step if not done. Vite `base` from `VITE_BASE`, GitHub Actions deploy to Pages,
> all CI gates in §18, About screen, credits and licences (MIT code, CC BY-SA 4.0 episode text), commit
> `pipeline/grounding/`. Report the bundle size and the gate output. Do not push; Stan pushes.
