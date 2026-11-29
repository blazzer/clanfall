# Clanfall design notes (handover)

Read `SPEC.md` (source of truth) and `AGENTS.md` (rules) first. This file records decisions made after real kids played it (ages 8–14), so you do not undo them by accident.

## What it is
Browser-only, deterministic (seeded PRNG, no runtime LLM, no network) political-crisis game. The player leads a cat clan through a crisis based on real history (resolved 25+ years ago) or an original tutorial, then sees a "Did you beat history?" reveal. Episodes are zod-validated JSON in `episodes/approved/`. In-world text never uses real names; those live only in `reveal`.

## Map of the code
- `engine/` pure, deterministic. State: meters, companions (trust / fallen / turned), faction relations, flags, log, events.
- `schema/` zod schemas. `episode.ts` (episode), `vocabulary.ts`, `facets.ts`, `upcoming.ts`.
- `pipeline/` validator (`validate.ts`), simulator (`simulate.ts`), prompts, kid-clarity judge prompt, banned words, story-terms.
- `game/` UI. `main.ts` renders screens as HTML strings, then `linkVocabulary()` underlines words. Pure helpers are split from DOM code so the root tsconfig (no DOM lib) typechecks: `music-theme.ts` vs `music.ts`, `vocab.ts` vs `vocab-dom.ts`.
- `tools/art/artkit.py` art pipeline (plan, generate, process, approve). Approve `shared` last. A re-run resets status to draft. Missing assets fall back to procedural sprites.

## Rules that came from player feedback (each is enforced by the validator or a test)
| Feedback | Rule |
|---|---|
| Friend always falls, announced a turn late | Every companion must be savable (`companion.unsavable`); a death is never foretold in a choice (`death.foretold`, `death.unavoidable`); status changes show only after the choice that caused them. |
| Cryptic wording | Every card and choice has a `plain` line (FK grade <= 5.5, `plain.missing`, `plain.fk`). Story-world words in `pipeline/story-terms.txt` must be explained (`term.unexplained`). |
| Hints repeated the icons | The Explain panel says which things a choice touches, never the direction. |
| Ending unclear about who survived | `renderFates` roll call: you, each companion, each clan mood start to end. |
| Rival mood looked static | Five mood bands plus a trend arrow after each choice. |
| Ending shown only once | Finished games stay saved; restart is explicit. |
| "Story so far" wanted | `storySoFar` with milestone icons. |
| Betrayal feels random | Turncoat rules below. |
| Grass crown made no sense | Episode glossary plus clickable vocabulary (below). |

### Turncoats
History decides on-path; trust decides off-path. A historical turncoat must turn if realistically possible (`turn.historyPath` >= 80%, `turn.historyLoyal` <= 20% loyal). The pipeline must also explore turning for companions who did not turn in history (at most one invented turncoat per episode). Each needs a `motive`, readable trust, and foreshadowing. Conditional beats: several beats may share a `turn`; the engine plays the first whose conditions hold and whose companion speaker is alive and not turned. The last beat for a turn must be unconditional.

## Vocabulary (underlined words)
- World vocabulary: `episodes/vocabulary.json` (kit, clan, deputy, den, prey, ...). True in every episode.
- Episode vocabulary: `intro.glossary` in the episode JSON. An episode term overrides a world term of the same text.
- Cast names, leader names and clan names are linked automatically from the episode.
- `game/vocab.ts` builds the term list and matcher; `game/vocab-dom.ts` wraps matches in `span.vocab[data-profile]`. Only the first match of a thing per text block is linked. Inside `.hints`/`.why` only people and clans link (those lines name meters such as "Prey", which are not the world word).
- Clicking or hovering opens the shared profile popup (`popup.ts`). A word inside a choice button opens its card and does not pick the choice (capture-phase handler).
- Add a world word: edit `episodes/vocabulary.json` (meaning 10-220 chars, plain language). Add an episode word: `intro.glossary`. `tests/vocab.test.ts` checks every linkable thing resolves to a card.

## Episode list (picker)
- 25 slots: one pinned row plus 24 cards in a scrolling 3-per-row grid (`EPISODE_SLOTS`, `layoutPicker` in `game/episodes.ts`). Built episodes come first, then coming-soon cards; coming-soon is trimmed to fit.
- Pinned = the episode this player last played (`loadLastPlayed`, saved when the play screen renders); the tutorial if none. When another episode is pinned, the tutorial is first in the grid. The filter never hides the pinned row.
- Built cards show the win-ending art and best result; coming-soon cards are dashed and inert. When an episode goes live, remove its card from `episodes/upcoming.json` and keep `episodes/facets.json` in step.

## Mobile
`game/mobile.css` (loaded after `styles.css`) only applies at 700px wide and below. The music toggle is fixed on desktop and scrolls away on phones. Untested on a real phone: name entry, ending, story screens.

## Planned: faction attacks (separate PR, branch `faction-attacks`)
Leader safety must not depend on "hide". Rule agreed with the owner:
- A faction whose attitude toward you is strained can attack you even if you stay away from the dramatic moment, unless a friend can protect you. Example (Caesar): Antony must be alive and in good standing to protect from the crowd; Brutus must be alive and must not have turned to protect from the senate. If Brutus turns, he does not protect, and that is one of the ways the leader dies.
- Strained faction and no protector: the attack comes and the leader falls. Strained faction but the protector is in good standing: the faction can still attack with lower probability; a second roll decides: both leader and companion fall, only the companion falls, or the attack fails.
- It is opt-in per episode (`attacks` in the episode JSON) and calibrated by simulation; see `docs/attack-simulation.md` for the numbers and the gates the validator enforces.
- UI: a one-time warning screen when a faction becomes able to attack (only the warning). If an attack comes, a separate "You are under attack" screen of about 5-6 seconds: portraits move toward each other (a companion can come from the other side), a sound and a cross-out when someone falls, a repelled attacker visibly retreats leaving the fallen behind, then the result.

## Operating notes
- Do not loosen balance thresholds; fix the episode or report why it cannot pass.
- Art: Gemini runs only on the owner's Windows machine; the cloud sandbox cannot reach it. `art/<id>/inbox` is raw, `out` is processed; if `process` crashes with Errno 22 on Windows, close handles on `out`, rename it and re-run.
- Open: kid-clarity judge (`pipeline/prompts/kid-judge.md`) not yet run on any episode; the end-to-end episode autopilot (SPEC M13) is not built; `package-lock.json` is out of sync with `package.json` (playwright).
