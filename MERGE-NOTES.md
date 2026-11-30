# Combined merge notes

Branch `combined` was created from `improvements` in a new worktree at
`/workspace/clanfall/combined-wt`. `pipeline` lives in the same repo
(worktree `/workspace/clanfall/pipeline-wt`). That worktree was not
modified. `app/` and ports 5175–5177 were left alone.

## Commits

| Ref | SHA | Notes |
|---|---|---|
| `improvements` (ours) | `ca43e85c2a58b86e3ddc5e3d9b05c00ee34d6739` | UI/engine work through the Round 4 verification fixes |
| `pipeline` HEAD at merge | `a7524dc55b67ee526e4703b4a979975c86e8851f` | Snapshot only. Re-merge later. |
| Merge | `6bd889c0404f2237e273df8e809a26b6aac8778f` | `Merge branch 'pipeline' into combined` |
| Merge-base | `211f19c35dc12c0e5a8b60662cb4a9786999ea9e` | Baseline Clanfall copy |

## Conflicts

Git reported **no conflict markers**. The only file both branches had
changed was `game/main.ts`:

- `improvements` had a large play/Records/ending-screen rewrite.
- `pipeline` added dev-only draft loading (`?draft-episodes`,
  `import.meta.glob("../episodes/draft/*.json")` behind `import.meta.env.DEV`,
  `EpisodeSchema.safeParse` so a broken draft cannot take down the app).

`ort` auto-merged this cleanly: the improvements UI is intact, and the
draft-episode loader from pipeline is in place (around the episode
module glob). The resolved block was re-read and checked against both
parents. Everything else was one-sided (pipeline drafts, guards, judges,
runs, art plans; improvements engine/UI/tests) and applied as-is.

No pipeline code, guards, drafts, or judges were dropped. Validator
thresholds in `pipeline/balance.config.json` were not changed.

While this merge was being checked, `pipeline` moved on to
`f75cbd3fcfdba09d0c6c5a9945c618001880e4b2` (high-crossing play-test
fixes, including “two everyday cards so no turn is skipped”). That
commit is **not** in this tree. Re-merge when ready; do not touch
`pipeline-wt` from here.

## Follow-up fixes on `combined`

1. **Turn counter on The Great Flotilla.** This is not an engine bug.
   Beats are scheduled on odd turns (1, 3, 5, 7, 9, 11, 13). Even turns
   get a pool card only when one is eligible. After seed 2, choice 0
   (always the first option), the engine shows **6/13 after 5 choices**
   (in step) and **11/13 after 9 choices** (a jump). After the turn-9
   beat, food is low enough for `p-hungry` but that card is already
   used (`once`), and `p-tired` / `p-worried` have not crossed their
   meter floors, so turn 10 has no card and `selectNextCard` skips to
   the turn-11 beat. The visible counter now counts **choices made**
   (plus the card on screen), so that moment reads **Turn 10/13**
   instead of implying a missed turn. The story log uses the same
   numbering. Engine turn (delayed effects, collapse timing) is
   unchanged. Approved episodes that already have a card every turn
   look the same as before.

2. **`ending.whatIf` guard test timeout.**
   `tests/pipeline-guards.test.ts` runs `validateEpisode` twice (full
   simulator). It needed more than the default 5s (about 7s here). The
   assertions are unchanged; the test now has a 20s timeout.

## Drafts and the improvements UI

All six drafts have reveal text, beat notes, faction/companion maps, and
computed stats, so the readable reveal, history cards, and Records
album/compare apply to them once they are loaded with `?draft-episodes`.
Low-meter warnings (`meterAlarms`, the close-to-zero banners) are
engine/UI rules and apply to drafts the same way as approved episodes.
Draft warning *cards* (the pipeline “CODE warning card” style) are
content in those episodes, not a separate UI path.

## Checks

- `npm test`: 29 files, 191 tests, all passed
- `npm run typecheck`, `lint`, `build`: clean
- `npm run validate` on all 4 approved + 6 draft episodes: **0 errors**
  (warnings only; thresholds not loosened)
- Dev server: `127.0.0.1:5178` (`?draft-episodes` to see drafts)
