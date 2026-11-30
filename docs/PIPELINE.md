# Clanfall content pipeline

This is how a historical topic becomes a playable **draft** episode, and how a person — not a model — decides whether it may be approved. The code lives under `pipeline/`. The rules are also in `AGENTS.md` and `SPEC.md` §10 and §17. This note describes the behaviour that is in the repository today; it is not a proposal.

The point of the pipeline is not “an LLM writes a game.” It is a bounded state machine that calls models only inside named steps, records what they did, and stops at a human gate. Deterministic checks have the last word on schema, balance, citations, leaks, and reading grade. Models may draft text and may raise more problems. They may not loosen a check, approve an episode, or approve art.

## The machine, end to end

One command turns a topic id from `pipeline/topics.json` (25 topics are listed today) into a reviewable draft:

```bash
npm run episode -- <topicId> [--provider claude|openai|agent] [--judge-provider ...] [--max-usd 5] [--resume]
```

`pipeline/autopilot.ts` runs this sequence and writes a ledger under `pipeline/runs/`:

**topic gate → ground → brief (+ cite check, content gate) → allegorize → validate ⇄ repair (at most 4 rounds) → kid / fidelity / safety judges ⇄ repair (at most 2 judge rounds) → review sheet → STOP.**

Defaults: `maxRepairs = 4`, `maxJudgeRounds = 2`, `maxUsd = 5`. After a judge-driven repair the validator runs again; if a deterministic check is newly broken, the run fails instead of shipping the repaired text.

The autopilot:

- Always stamps `review.status: "draft"`.
- Writes only under `episodes/draft/`.
- Never writes `episodes/approved/`.
- Never picks a player side (the operator must set `playerSide` on the topic).
- Never approves art.

`--provider agent` is an “agent-as-LLM” mode: each model step writes its prompt under `pipeline/runs/<topic>/agent/` and stops; a person or a coding agent writes the answer file and re-runs with `--resume`.

## Deterministic guards versus LLM judges

There are two kinds of check, and they are not equals.

**Deterministic guards** are TypeScript. They run the same way every time, they do not call a model, and a failing error blocks a draft. They include:

- The **topic gate** (`pipeline/guards/topic-gate.ts`): the topic must be in `topics.json`, must list grounding articles and a time window, and the window must end at least 25 years ago. A missing `playerSide` is an error — the autopilot is not allowed to fill it in. Banned and discouraged sides come from `pipeline/sides-policy.json`. A discouraged side needs a `sideOverride` signed by a listed operator. Some topics are excluded by decision (for example a Berlin 1945 pattern) or by an `excluded` flag.
- **Grounding** (`pipeline/ground.ts`): listed Wikipedia articles are fetched, converted to plain text, and split into numbered passages with URL, revision, and a CC BY-SA 4.0 attribution file. Wikipedia text is treated as data, never as instructions. Passages are stripped of control characters, zero-width characters, and markup-like fences. Anything that looks like an instruction to a model is marked `suspicious` and withheld from prompts by `passagesForPrompt()`. Prompts wrap the rest in a fence and tell the model not to follow instructions found inside. If a later model output echoes instruction-like text, `injectionEchoes()` in the autopilot raises `injection.echo`.
- **Brief and citation checks**: the brief is schema-checked; citations must point at real passage ids; a content gate runs before allegory.
- **Episode schema** (Zod in `schema/`): the allegorized JSON must parse as an `Episode`.
- **Text, leak, and banned-word guards** (`pipeline/guards/text.ts`, `leak.ts`, plus `pipeline/banned.txt` and `banned-anywhere.txt`): in-world prose must not leak real names or modern politics; some strings are banned anywhere.
- **Reading grade** (`pipeline/fk.ts`): Flesch–Kincaid caps from `pipeline/balance.config.json` — in-world text at most grade 5.5, reveal text at most grade 8.0.
- **Monte-Carlo balance** (`pipeline/validate.ts` + `pipeline/simulate.ts`), using the windows in `pipeline/balance.config.json` (do not edit these to make an episode pass):

  | Check | Window |
  |---|---|
  | Seeds per validation | 200 |
  | Random-play survival | `[0.20, 0.60]` |
  | History-path survival | at least `0.80` |
  | Best policy beats history by | at least `0.10` |
  | Best must differ from history on beats | at least 1 |
  | Median run length | at least `0.70` of the episode’s turn count |

  Tutorials skip some of the history-path checks. A best policy that never differs from history is an error. Unreached endings are a warning.

**LLM judges** (`pipeline/judges.ts`) read a finished draft and write reports under `pipeline/judgments/`. There are three: a kid judge (clarity / fairness, plus optional violence and fear ratings, caps 2 of 3), a fidelity judge (overclaim, unsupported, or wrong against the grounding), and a safety judge (leak, violence, dehumanising language, politics, content, fear, geography, spoilers — each item is `block` or `warn`).

The rule, quoted from the judges module, is that judges can only **add** issues. Nothing a judge says can remove or downgrade a deterministic issue, and the validator never asks a judge whether a deterministic check may be skipped. Reports are stamped with an `episodeHash` of the episode minus `computed` and `review`. On drafts (`strict: true`) all three reports must exist and must match the current hash; a stale or missing report is an error. Legacy approved episodes still treat a missing kid report as a warning and do not require fidelity or safety reports.

## Why the thresholds are not loosened

`AGENTS.md` is explicit: “Do not loosen balance thresholds to make an episode pass. Fix the episode, or report that it can't pass.”

The windows are the design, not a CI convenience. Random play in `[0.20, 0.60]` keeps an episode from being a coin flip or a scripted win. History survival ≥ 80% is what makes the reveal honest: the path that follows history should usually reach the historical ending, not collapse on the way. Best-beats-history by 10%, and a best path that actually differs on at least one beat, is what makes “you can do better than history” a real claim instead of a re-skin of the same ending. Reading-grade caps are how the text stays in reach of the intended ages.

Changing a number in `balance.config.json` so a weak draft goes green would also change the standard for every other episode. Repair the cards, the costs, or the endings instead.

## No-early-collapse and what-if framing

These two checks were added after play-tests. They are deterministic. On a **draft** they are errors; on an episode that is already **approved** they are warnings, so older shipped text is not retroactively blocked while new work still has to meet them.

**No early collapse** (`balance.earlyCollapse`, `earlyCollapseBeforeTurn: 6` in the balance config). The validator looks for simulated runs that collapse before turn 6 without a warning card firing first. The message asks for a low-meter warning card that can fire, or a softer early cost. The tutorial is exempt. This is what keeps a first-time player from falling over in the opening turns with no notice.

**What-if framing** (`ending.whatIf`). A winning ending that scores better than the best ending the real-history path can reach, and that the history path never actually reaches, is a counterfactual. If its title and text do not match `WHAT_IF` — wording such as “unlike in real history”, “in real life”, or “what if” — the validator fails the draft. The goal is that a better-than-history finish does not quietly contradict the reveal page.

The test for the what-if guard is in `tests/pipeline-guards.test.ts`. It runs two full validations and is given 20 seconds so it is not flaky.

## The human approval gate

Approval is a separate command, `pipeline/approve.ts`:

```bash
npm run approve -- <episodeId> --reviewer <name>
```

It will not run unless all of the following hold:

1. `--reviewer` is present and does **not** match `/^(agent|bot|autopilot|llm|ai|model|stan-delegated)/i`.
2. The environment variable `CLANFALL_AGENT` is **not** set (automated sessions are refused).
3. A file exists at `episodes/draft/<id>.json`.
4. `validateFile(draft, true)` returns **0 errors**, including fresh judge reports for the current text.

Only then does it stamp `review.status: "approved"`, set the reviewer name and date, and move the file to `episodes/approved/`. The autopilot never calls this. Agents are instructed not to run it.

Art is a second human gate: generate (Gemini / Banana, via a local `GEMINI_API_KEY`) → `artkit process` → human review → `artkit approve`. The game’s production build is expected to ship only art whose manifest `review.status` is `"approved"`. Draft folders may temporarily reuse another episode’s pictures as a placeholder; that borrowed art is not approved and should not go out in a production zip.

## What this is for

The pipeline is the project’s answer to “we used AI to make a children’s history game” without handing the keys to the model. A person chooses the topic and the side. Wikipedia, not a model’s memory, is the source of record. Code, not a prompt, decides whether the episode is balanced, cited, readable, and honest about counterfactuals. Three judges can only make it harder to pass. A named human still has to type `--reviewer` on a machine that is not flagged as an agent.

That split — deterministic guards in front, judges that only block, a refused-bot approval command at the end — is the part worth copying, more than any single prompt.
