# Clanfall — Build Spec (v0.1)

Working title. A browser-only, deterministic political-crisis game. The player leads a feral cat or dog clan
through one self-contained crisis episode based on a real historical event, then sees how real leaders handled it
and whether the player beat their result.

Audience: the author's own kids (assume ages 8–14). **Not** a commercial portal product. No ads, accounts,
analytics, IAP, or COPPA/portal constraints. Desktop browser only.

---

## 1. Non-negotiables

1. **No LLM at runtime.** The game makes zero network calls. Everything ships as static files.
2. **Deterministic engine.** Same episode + same seed + same choices = same outcome, bit for bit.
   The engine never calls `Math.random`, `Date`, or `performance.now`. All randomness comes from a seeded PRNG
   (mulberry32) stored in game state.
3. **Episodes are data, not code.** Authored offline by an LLM pipeline from historical sources, validated
   by machine, approved by a human, and bundled as JSON.
4. **One engine, two consumers.** The browser game and the offline balance simulator import the *same*
   `engine/` module. The validator can only be trusted if it runs the real game rules.
5. **Resolved history only.** Events at least 25 years old. No live news feeds, no current elections or wars.

## 2. Core game design

### 2.1 Loop
An episode is `turns` long (8–14). Each turn shows one **card**: a speaker (deputy, healer, envoy, scout, elder),
a short dilemma (≤ 45 words), and 2–3 choices (≤ 8 words each). Picking a choice applies effects and advances
the turn. The whole episode takes 10–20 minutes.

### 2.2 Meters (0–100, start 40–65)
| key | Cat clan label | Dog pack label | meaning |
|---|---|---|---|
| `food` | Prey | Food | economy, supplies |
| `unity` | Unity | Loyalty | internal support |
| `strength` | Borders | Fangs | military/security |
| `honor` | Code | Trust | legitimacy, reputation |

**Any meter at 0 ends the episode immediately in collapse.** Meters clamp at 100. The UI never shows
exact deltas before a choice; it shows a small "something will change" pip on affected meters (Reigns-style),
so the player reasons about consequences instead of doing arithmetic.

### 2.3 Relations
Each non-player faction has a relation to the player, −100..100. Relations drive endings and card conditions
but do not end the game on their own.

### 2.4 Flags and delayed effects
Choices can set or clear string flags (memory of what the player did). A choice can also schedule a
**delayed effect**: N turns later it lands with a one-line message ("Many raiders came back hurt.").
Delayed consequences are what make a short card game feel like statecraft rather than a quiz. Every episode
must have at least 2.

### 2.5 Beats and pool
- **Beats** are the historical spine: fixed decision points on fixed turns. Each beat maps to a real decision
  real leaders faced, and exactly one of its choices is tagged `historical: true`.
- **Pool cards** fill the other turns. Each has optional `conditions` and a `weight`; the engine picks among
  eligible, not-yet-used cards using the seeded PRNG. Pool cards represent side pressure (hunger, hot-headed
  warriors, scared kits, opportunistic neighbors).
- If no pool card is eligible on a filler turn, the engine skips to the next turn.

### 2.6 Endings and score
At the end (or on collapse) the engine evaluates `endings` in order; the first whose conditions match wins.
The last ending must have no conditions (fallback).
`score = sum(meters) + ending.bonus` (collapse endings have a negative bonus).

### 2.7 "Did you beat history?"
The **history baseline** is computed offline by the validator, not authored: replay the episode taking the
`historical` choice on every beat and the `historical` choice on pool cards (or choice 0 if none is tagged),
over 200 fixed seeds. The mean score is stored in `episode.computed.historyScore`. The end screen compares
the player's score with it and shows the **Reveal card**: what really happened, what leaders chose and why,
what they could not know at the time, and 1–3 sources.

Reveal wording rule: counterfactual outcomes are framed as "what *might* have happened", never as fact.

### 2.8 Species
> **Superseded in part by §12.1:** the player no longer chooses a species.
Episodes refer to factions by abstract id (`player`, `rival`, `third`…). At episode start the engine assigns
cat/dog species to factions from the seed, unless the player picks "My clan is: Cats / Dogs" on the start
screen. **Never fix a real nation or people to a species.** Labels (meter names, speaker titles) switch per
player species.

### 2.9 Companions and permadeath
Each episode has 2–4 named **companions** (deputy, closest friend, healer, a brother or sister in arms),
with in-world names. They speak on cards and the player gets attached to them.
- Effects can `kill` a companion. **A death is permanent for that playthrough.** That companion's cards
  are skipped from then on, and their `onDeath` effects apply (usually a big unity loss plus the loss of
  what they brought, e.g. strength).
- Each death gets one memorial line (≤ 25 words): who they were and what they held. It never describes
  injuries or how the body was treated. The end screen lists the fallen with their lines.
- **Companions who died in real history die on the history path.** A skilled player can save some, but
  not cheaply: saving a companion should cost meters or relations, so it is a real trade-off.
- The leader can die too, through an ending flagged `leaderFalls`. The clan's fate then depends on the
  surviving companions and meters (the deputy takes over), so leader death is not automatically game over.

## 3. Data model (implement with zod in `schema/episode.ts`; export inferred types)

```ts
type MeterKey = "food" | "unity" | "strength" | "honor";
type Meters = Record<MeterKey, number>;

type Condition =
  | { meter: MeterKey; op: "<" | "<=" | ">" | ">="; value: number }
  | { relation: string; op: "<" | "<=" | ">" | ">="; value: number }
  | { flag: string }            // flag is set
  | { notFlag: string }         // flag is not set
  | { all: Condition[] }
  | { any: Condition[] };       // no string expressions, no eval, ever

interface Effects {
  meters?: Partial<Record<MeterKey, number>>;   // deltas, each in [-25, 25]
  relations?: Record<string, number>;           // deltas, each in [-40, 40]
  setFlags?: string[];
  clearFlags?: string[];
  delayed?: { inTurns: number; text: string; effects: Omit<Effects, "delayed"> };
}

interface Choice { id: string; label: string; effects: Effects; historical?: boolean; after?: string } // after: ≤ 20-word result line

interface Card {
  id: string;
  speaker: "deputy" | "healer" | "scout" | "elder" | "envoy" | "warrior" | "kit";
  speakerFaction?: string;       // for envoys
  text: string;
  choices: Choice[];             // 2–3
}

interface Beat extends Card { turn: number }
interface PoolCard extends Card { weight: number; conditions?: Condition[]; once?: boolean /* default true */ }

interface Ending {
  id: string;
  title: string;
  text: string;                  // ≤ 60 words, in-world
  bonus: number;
  conditions?: Condition[];      // omitted only on the last (fallback) ending
  collapse?: boolean;
}

interface Companion {
  id: string; name: string;      // in-world name, e.g. "Gorse-Pelt"
  role: "deputy" | "friend" | "healer" | "sibling" | "envoy";
  historicalFate: "survived" | "died";
  memorial: string;              // ≤ 25 words, no injury detail
  onDeath: Omit<Effects, "delayed" | "kill">;
}
// Additions to existing types:
//   Effects.kill?: string[]                       companion ids
//   Condition += { alive: string } | { dead: string }
//   Card.speakerCompanion?: string                card is skipped once this companion is dead
//   Ending.leaderFalls?: boolean
//   Episode.companions: Companion[]               2–4
//   Episode.reveal.companionMap: Record<string, string>   companion id -> real person

interface Episode {
  schemaVersion: 1;
  id: string;                    // kebab-case
  title: string;                 // in-world title, no real names
  turns: number;                 // 8–14
  factions: { id: string; name: string; startRelation?: number }[];  // includes "player"
  startMeters: Meters;
  beats: Beat[];
  pool: PoolCard[];
  endings: Ending[];
  reveal: {
    realEvent: string;           // "Cuban Missile Crisis"
    when: string;                // "October 1962"
    where: string;
    factionMap: Record<string, string>;   // faction id -> real actor
    whatHappened: string;        // ≤ 180 words, ~grade 7
    whatTheyCouldntKnow: string; // ≤ 80 words
    beatNotes: Record<string, string>;    // beat id -> 1–2 sentences on the real decision
    sources: { title: string; url: string }[];
  };
  review: { status: "draft" | "approved"; reviewer?: string; date?: string; notes?: string };
  computed?: { historyScore: number; stats: SimStats; validatorVersion: string };
}
```

## 4. Engine contract (`engine/`, pure TypeScript, no DOM, no I/O)

```ts
newGame(ep: Episode, seed: number, opts?: { playerSpecies?: "cat" | "dog" }): GameState
currentCard(ep: Episode, s: GameState): Card | null        // null when over
choose(ep: Episode, s: GameState, choiceIndex: number): GameState   // returns a NEW state; never mutates
isOver(s: GameState): boolean
result(ep: Episode, s: GameState): { ending: Ending; score: number; meters: Meters; log: LogEntry[] }
```

Turn resolution order (fixed, tested): apply choice effects → clamp → land delayed effects due this turn →
clamp → collapse check → advance turn → select next card (beat if scheduled, else pool draw, else skip).
`GameState` is plain JSON (serializable to localStorage) and includes the PRNG state.

## 5. Validator and balance simulator (`pipeline/validate.ts`)

Run: `npm run validate -- episodes/draft/<id>.json`. Exits non-zero with a machine-readable error list
(the LLM repair loop feeds this back to the model).

**Structural:** zod schema; unique ids; every referenced faction/flag exists (a flag that is read but never set
is an error; a flag set but never read is a warning); beats on distinct turns within `turns`; exactly one
`historical` choice per beat; last ending unconditional; every `reveal.beatNotes` key is a beat id.

**Text:** word limits above; Flesch-Kincaid grade ≤ 5.5 for cards/choices/endings, ≤ 8 for reveal; banned-terms
list (`pipeline/banned.txt`: real country/leader names inside in-world text, slurs, gore words, weapons-of-mass-
destruction terms in in-world text); every source URL is a Wikipedia or .edu/.gov/museum URL that appeared in
the grounding set.

**Balance (Monte Carlo, 200 seeds per policy, same engine):**
| check | target (tunable in `pipeline/balance.config.json`) |
|---|---|
| random policy survival rate | 20–60% ("overwhelming odds") |
| history policy survival rate | ≥ 80% |
| best policy found (beam search over beat choices, MC rollouts for pool) vs historyScore | beats it by ≥ 10% |
| best policy found differs from history on ≥ 1 beat | yes |
| dominated choice (another choice on same card is ≥ on every meter and relation, > on one) | none |
| every ending reached by some policy | yes (warning if not) |
| median episode length (turns played) | ≥ 70% of `turns` |

**Companions:**
- Every companion's death is reachable by some policy.
- Every companion with `historicalFate: "died"` dies on the history path in ≥ 80% of seeds.
- The best policy found keeps at least one of those companions alive.
- Memorial lines pass `banned-anywhere.txt`.

**Player side:** the topic has an operator-set `playerSide`. The episode's `reveal.factionMap.player`
matches it. The side is not banned for the episode's dates. A discouraged side has a complete
`sideOverride`. Any failure here is an error, not a warning.

**Suicide and gore screen:** `pipeline/banned-anywhere.txt` applies to **all** text, the Reveal included:
suicide terms, execution methods, torture, mutilation, and descriptions of the dead. Any hit fails the
episode.

Writes `computed` back into the episode file and a one-page HTML review sheet to `review/<id>.html`:
every card, every choice with effects, the flag graph, sim stats, ending reach counts, the reveal, and sources.
The human approval step is reading that sheet (target: 10 minutes) and setting `review.status = "approved"`.

## 6. Content pipeline (`pipeline/`)

Not a "no writer" pipeline: the LLM is the writer, the validator is the editor, a parent is the publisher.

1. **Topic**: human adds an entry to `pipeline/topics.json` (event name, Wikipedia article titles, notes).
2. **Ground**: `npm run ground -- <topic>` fetches the listed Wikipedia articles (REST API, plain text) into
   `pipeline/grounding/<topic>/`. All facts in the brief must come from these files.
3. **Brief** (`prompts/brief.md`): LLM produces `briefs/<topic>.json` — actors, timeline, 4–7 real decision
   points with the options that were actually on the table, what was chosen, outcome, with a quote/locator
   from the grounding text for each fact.
4. **Allegorize** (`prompts/allegorize.md`): LLM turns the brief into an episode JSON in `episodes/draft/`.
   Use `episodes/approved/island-standoff.json` as the format example.
5. **Validate → repair**: run the validator; on failure, give the error list back to the LLM with the file;
   max 4 rounds. Then stop and report.
6. **Review**: human reads `review/<id>.html`, approves, moves the file to `episodes/approved/`.
7. **Art (when needed)**: if `art/<id>/out/manifest.json` is missing or stale, run SPEC §13 —
   art-direction → `artkit plan` → `artkit generate` (Gemini Nano Banana) → `artkit process` → human
   opens `review.html` → `artkit approve`. The game keeps working on procedural portraits until art is
   approved. Cast art must cover every companion (sheet → alive/fallen/turned) so the §12.3 roster can show
   named faces throughout play.

LLM provider: pluggable (`pipeline/llm.ts`, interface `complete(system, user, jsonSchema?)`). v0 needs
**no API key for text**: steps 3–5 can be run by the Cursor/Claude Code agent itself following the prompt
files, with the validator as the gate. **Image generate** needs `GEMINI_API_KEY` in `.env` (see §13.4).

## 7. UI and art direction (`game/`)

- **Look:** coarse, blocky, Minecraft-adjacent. 2D pixel art at 16×16 / 32×32 native, scaled with
  `image-rendering: pixelated` by integer factors. A fixed "Leader's Den" scene (block-built cave, fire, clan
  banner) with the speaker sprite in front and the card below.
- **Sprites are procedural, no artist:** `game/sprites/` draws cats and dogs on a canvas from a few hand-made
  16×16 template masks (head, ears ×3, body, tail) plus palettes (pelt, pattern: solid/tabby/patches, eye
  color, scar). Seeded from faction + role so the same episode looks the same each time.
- **Readability beats retro:** card text in a clean sans at ≥ 20px; pixel font only for titles and meter
  labels. Contrast AA. Keyboard: 1/2/3 to choose, Enter to continue.
- **Screens:** Episode picker (grid of episode tiles with best score / "beat history" badge) → start
  (choose Cats/Dogs/Random) → play → ending → Reveal card → back to picker.
- **Feedback:** meter bars animate; delayed-effect landings show a "Remember when…" banner; collapse and
  leader death are shown as a solemn memorial screen, not gore.
- **Persistence:** `localStorage` wrapped in try/catch; store best score and outcome per episode, plus an
  in-progress save.
- **Desktop only:** minimum viewport 1024×640; below that, show a "Please play on a computer" screen.

## 8. Stack and layout

TypeScript everywhere (so the simulator shares the engine). Vite, vanilla TS + a tiny view layer (or Preact),
zod, vitest, tsx for scripts. No backend. Build output is static and can be opened from GitHub Pages,
Cloudflare Pages, or `npm run preview`.

```
engine/        pure rules: state, prng, conditions, effects, turn loop
schema/        zod schema + types
game/          UI, sprites, screens, storage
pipeline/      ground.ts, validate.ts, simulate.ts, review-sheet.ts, llm.ts, prompts/, banned.txt
episodes/      draft/, approved/   (game bundles approved/ only, via import.meta.glob)
review/        generated HTML review sheets (gitignored)
tests/         engine + validator tests
```

## 9. Milestones (one per Cursor session; each ends with green tests)

| # | Deliverable | Acceptance |
|---|---|---|
| M0 | Scaffold, zod schema, types, sample episode parses | `npm test` green; `island-standoff.json` passes schema |
| M1 | Engine | Determinism test (same seed + choices → identical state JSON, 1,000 random runs); resolution-order tests; delayed effects; collapse; endings; ≥ 90% line coverage on `engine/` |
| M2 | Validator + simulator + review sheet | All §5 checks implemented with unit tests using small fixture episodes; runs on sample episode and prints stats; sample episode gets tuned until it passes |
| M3 | Playable UI with placeholder rectangles | Can finish the sample episode end-to-end with keyboard; reveal shows history comparison; save/resume works |
| M4 | Procedural pixel sprites + den scene + polish | Cats and dogs distinguishable at a glance; 6 speaker roles visually distinct; no layout shift on card change |
| M5 | Pipeline: ground, brief, allegorize, repair loop | One new topic goes from `topics.json` to a validated draft with no hand edits to the JSON |
| M6 | Content: 6 approved episodes; playtest | Kids play; log where they quit or get confused; retune `balance.config.json` |

## 10. Content policy (enforced by prompts + banned list + human review)

- Allowed: diplomatic standoffs, blockades, succession disputes, alliances, sieges, famine *response*
  decisions, reforms, negotiations. Peril, battle, and leader death are allowed if stylized.
- Excluded from the topic list: genocide, slavery, ethnic cleansing, sexual violence, terror attacks,
  torture, events < 25 years old, anything a reviewer would need to defend to another parent.
- In-world text never names real countries, people, religions, or ethnic groups; real names appear only in
  the Reveal card.
- Nuclear or chemical weapons become in-world natural hazards (boulders, flood, fire), never weapons.
- **Suicide:** every topic has a `window` (start and end date) in `topics.json`.
  - If a central figure dies by suicide **inside** the window, the event is excluded.
  - If the suicide falls **outside** the window (e.g. Hannibal, 203 BC window, suicide around 183 BC), the
    episode is allowed, but no episode text mentions it. That includes the Reveal, which ends at the
    window and never covers the figure's later life or death.
  - Checked at the brief stage (`fate` fields) and again by `banned-anywhere.txt`.
- **Excluded by decision, whatever the window:** Berlin 1945.
- **Player side is a human decision.** The LLM suggests sides (`sideOptions` in the brief) and never picks
  one. The operator sets `playerSide` in `topics.json`, and no episode is generated or validated without it.
  `pipeline/sides-policy.json` lists:
  - **banned** player sides (Nazi Germany, 1933–45). These are never overridable.
  - **discouraged** player sides (Empire of Japan 1931–45, Soviet Union 1917–91). These need
    `sideOverride: { reason, approvedBy, date }` in the topic entry.
  - Rivals are not restricted: a banned regime can be the opposing faction (e.g. the invader in
    `fall-of-france-1940`). Candidate list and exclusions: `pipeline/episode-candidates.md`.
- **Deaths:** state them plainly ("was killed in the battle", "was captured and executed", "died of
  illness"). Never mention wounds, bodies, or methods of execution.

## 11. Launch topics (suggested)

1. Cuban Missile Crisis, 1962 — sample episode included
2. Berlin Blockade and Airlift, 1948–49 — a cut-off den supplied over the ridge
3. July Crisis, 1914 — one bad choice drags every clan into war (history = collapse; the player can beat it)
4. Magna Carta, 1215 — the barons force the leader to accept the Code
5. Elizabeth I and the Armada, 1588 — a small clan versus a great one
6. The Congress of Vienna, 1814–15 — making a peace that lasts after a long war


## 12. v0.2 — playtest fixes (supersedes earlier sections where it conflicts)

Source: first playtest of `caesar-4-ides` and `island-standoff` by the operator. Each item names the
problem seen, then the change.

### 12.1 Species: the player is always cats
**Seen:** the Cats / Dogs / Random picker changes only the meter label words and the head sprite. No rule,
condition or effect reads species (checked in `engine/`). It is a cosmetic choice that costs a screen.
**Change:**
- Remove the picker. `playerSpecies` is always `"cat"`. Remove the dog meter labels.
- Keep per-faction species for **non-player** factions (seeded, as today): rival and third clans may be
  dogs. This still gives clans a distinct look at a glance, and §2.8's rule stands (no real nation is
  fixed to a species).
- The engine option `playerSpecies` may stay for tests; the UI never sets it.

### 12.2 Briefing screen before play
**Seen:** the start screen goes straight to the species picker. The player has no idea who is who, where
they are, what they want, or what the clan names mean.
**Change:** new episode field and a new screen between the picker and the first card.
```ts
intro: {
  trueStoryFrom: string;   // "about 2,100 years ago". No real names. Shown as "A true story from ___".
                           // RULE (pipeline/years-ago.ts): always "about N years ago", N rounded: event before 1900 (incl. BC)
                           // to the nearest 100; 1900-1999 to the nearest 10; 2000+ to the nearest 5. Never an exact "2044 years".
  premise: string;         // ≤ 60 words, in-world: where you are, what you want, what threatens you
  goal: string;            // ≤ 15 words
  yourClan: { blurb: string };                         // ≤ 25 words
  rivals: { factionId: string; blurb: string }[];      // every non-player faction, ≤ 20 words each
}
Companion += { blurb: string }   // ≤ 20 words: who they are to the player; may hint at a flaw, never a spoiler
```
Screen layout: title · "A true story from …" · premise · goal · **Cast** (portrait, name, blurb for each
companion) · **Other clans** (emblem colour, name, blurb) · `[Begin]` `[Back]`. No spoilers: blurbs may
foreshadow a trait ("trusts the Old Code more than any leader") but never an outcome. Real names stay in the
Reveal only. Draft texts for the three existing episodes: `episodes/intro-drafts/intro-drafts.json`.

### 12.3 Roster strip on the play screen (named cast always visible)
**Seen:** companions appear only as a role word ("deputy", "envoy") on a card. Nothing shows who is alive,
who is a friend, or who is wavering. The player cannot keep the cast straight.
**Change — hard UI rule:**
- A **persistent roster strip** sits under the meters for the **entire** play (and on the briefing Cast row).
  Every companion has: **portrait + in-world name** at all times. Names never disappear when someone falls
  or turns; the slot stays so the player can still refer to them.
- The speaking card header shows the companion's **name** (role in smaller text) when `speakerCompanion` is
  set — not only the role word.
- **Statuses are revealed only after the fact.** The strip starts with everyone alive and (if `canTurn`)
  trust = steady. It must never foreshadow a future death or betrayal (no skulls, spoilers, or "will turn"
  hints before the event). Status updates only after the engine has applied the choice:
  - **Trust / how they feel** (steady → wavering → bitter) updates after a choice that moved `effects.trust`.
  - **Fallen** / **turned** update only after the fall/betrayal interstitial (§12.5) for that `FallEvent`.
- Other clans: small emblem + three-state mood (warm / wary / hostile) from `relations`, also after the
  choice resolves. Exact numbers are never shown (§2.2).
- The speaker's roster portrait is highlighted while they speak.

### 12.4 Companion states and betrayal
**Seen:** companions can only die. A deputy or friend can never turn against you, yet the Caesar episode's
ending says "friends turned" with no friend ever visibly turning.
**Change:**
```ts
Companion += {
  canTurn?: boolean;
  trust?: number;                 // start value, default 60, range 0–100
  turnsWhen?: Condition;          // evaluated after every resolved choice; if true and still alive → turned
  onTurn?: Omit<Effects, "kill" | "delayed">;
  turnLine?: string;              // ≤ 25 words, in the companion's voice, shown at the moment they turn
  historicallyTurned?: boolean;   // true for the real-history betrayer
}
Effects += { trust?: Record<companionId, number> }       // deltas, each in [-30, 30]
Condition += { trust: string; op: "<"|"<="|">"|">="; value: number } | { turned: string }
```
- Status per companion: `alive | fallen | turned`. A turned companion stays in the roster, marked, and
  their cards are skipped **unless** the card has `conditions: [{ turned: id }]` (so the author writes what
  the betrayer says and does).
- Trust moves only through `effects.trust`, so the player's earlier choices visibly cause the betrayal:
  the author must give at least two choices that lower trust and at least one that restores it, at a cost.
- Validator (§5 additions): a `historicallyTurned` companion turns on ≥ 80% of history-policy runs; the best
  policy found keeps at least one such companion loyal; a companion with `canTurn` has a reachable turn and
  a reachable "stays loyal" path; `turnsWhen` references only existing ids.

### 12.5 The fall moment
**Seen:** deaths surface only on the final screen. The player never sees the moment someone falls.
**Change:** after each `choose()`, the engine returns `state.events: FallEvent[]` (empty most turns):
```ts
FallEvent = { kind: "fallen" | "turned"; companionId: string; turn: number; line: string }
```
Before showing the next card, the UI shows a full-screen **interstitial** for each event:
- Large portrait of the companion. Fallen: dimmed, with a small moon-stone mark. Turned: normal colour but
  with the rival faction's clay mark.
- Heading: "Storm-Paw has fallen" / "Briar-Friend has turned against you".
- The line: `memorial` for fallen (no injury detail, §2.9), `turnLine` for turned.
- What it costs: the meter changes that came with it, as the usual three-state pips, no numbers.
- `[Continue]` (Enter). The roster strip updates after Continue.
A leader death (`leaderFalls` ending) gets the same interstitial before the ending screen.

### 12.6 Leaving early, and early endings
**Seen:** there is no way out of a run except closing the tab; refresh returns to the episode list;
"Resume" exists only on the start screen next to buttons that silently delete the save; an early collapse
shows a generic "A meter hit zero" ending and then the Reveal tells the whole real story as if you had
finished it.
**Change:**
- **Leave** button and Esc during play → dialog: *Keep playing* / *Save and leave* / *Abandon episode*.
  Abandon records nothing and skips the Reveal.
- The picker shows **Continue (turn x of y)** on any tile with a save. **Begin** on an episode that has a
  save asks "Replace your saved game?" first. Nothing deletes a save silently.
- Persist the current screen (picker / briefing / play) so a refresh returns to where you were.
- **One collapse ending per meter.** `Ending.collapseMeter?: MeterKey`. Text is in-world and names the
  cause ("The prey ran out and the clan scattered"), never "a meter hit zero". The engine picks the ending
  for the meter that hit zero (food, unity, strength, honor order on ties). Validator: all four exist.
- **Ending screen** states how far you got ("Turn 4 of 10 — the clan collapsed") and lists the last three
  log entries as "What happened".
- **Your path vs history** panel, on the ending and in the Reveal: for each beat reached, the player's
  choice label next to the historical choice label and `beatNotes[beatId]`. Beats not reached are listed as
  "Not reached" with the same `beatNotes`, so an early exit still teaches. The Reveal opens with "You ended
  at turn N".
- **Best score and "Beat history"** are recorded only for runs that reached the last turn. A collapse score
  is stored but flagged `collapsed` and never earns the badge (the history baseline is a full-length run, so
  comparing it with an early collapse is meaningless).

### 12.7 Input handling (bug)
**Seen in `game/main.ts`:** the play screen registers a `keydown` listener on every render and removes it
only when a number key is pressed. After any turn answered by mouse, a stale listener stays registered with a
closure over an old card and state. On later screens (ending, briefing, Reveal) pressing 1–3 fires those
stale listeners, which call `choose()` on old state and can put the player back into a finished or earlier
game. This is read from the code, not reproduced.
**Change:** one `keydown` listener, registered once at startup, which reads the *current* screen and maps
the key to an action through a pure function `keyToAction(screen, key)`. Unit-test that function: digits do
nothing outside the play screen; digits beyond the choice count do nothing; Esc opens the Leave dialog.

### 12.8 Portraits: identity per companion
**Seen:** `drawCreature(canvas, species, card.speaker, faction)` picks the palette by hashing
`faction + ":" + role`. Every "deputy" in an episode looks the same, two roles can collide on one pelt, the
card shows the role word instead of a name, and `card.speakerCompanion` is never used by the UI.
**Change:**
- Key the look by **companion id**; non-companion speakers by `faction + role`.
- Within one episode no two companions share a pelt: assign by index into the palette list, then vary
  pattern (solid, tabby, patch, socks), eye colour, ear shape and tail from the id hash.
- Roles add a mark: deputy = clan-colour stripe, healer = herb bundle, elder = white muzzle, warrior =
  scar or notched ear, scout = leaf, friend = a woven band. Turned companions swap the stripe to the rival
  colour. Fallen companions are drawn dimmed.
- Port the 32×32 `portrait()` from `tools/art/render_concepts.py` to TypeScript as the drawing routine
  (it already has these features and reads well at 8× scale). Cats and dogs both, since non-player factions
  can be dogs.
- The card header shows the companion's **name** (and role in smaller text) when `speakerCompanion` is set.
- Clan colours: player blue, first other clan purple, second other clan amber. Used on stripes, emblems and
  the briefing screen.

### 12.9 Content rules added
- **Physical possibility.** Every threat in a card must be possible in the episode's own geography: rocks
  fall only on what lies directly below them; nothing rolls across water; fire jumps a gap only with wind.
  Check this in review; the validator cannot.
- **Vocabulary.** A clan lives in a **camp**. A **den** is one nook: the leader's den, the healer's den. UI
  scene names (Leader's Den) keep "den". In-world text never calls a clan's home a "den".
- `island-standoff` and `marsh-withdrawal` were rewritten under this rule: "Little Island" is now
  **Little Ridge**, a ridge directly above Hilltop's camp, across a river from Far-Marsh. Pine Ridge looms
  over Far-Marsh's camp the same way. Faction ids are unchanged.

### 12.10 Side overrides need an operator
`marsh-withdrawal` carries `sideOverride.approvedBy: "operator-trial"`. The validator accepts any non-empty
string. Add `"operators": ["stan"]` to `pipeline/sides-policy.json` and fail the episode unless
`approvedBy` is in that list. Agents may propose a side or an override; they may not sign one.

---

## 13. Art pipeline (LLM-generated pixel art; v0.3)

Goal: the concept look (`assets/concept/island-standoff/*`, `tools/art/render_concepts.py`) is produced by an
image model for every episode, then made consistent by deterministic code. The model supplies shapes and mood;
the code supplies palette, size, outlines, framing, variants and checks. No model call happens at runtime.

### 13.1 Flow
```
approved episode ──(LLM: pipeline/prompts/art-direction.md)──> art/<id>/direction.json   [human reads]
direction.json ──> artkit plan ──> art/<id>/prompts/NN-*.md                              [deterministic]
artkit generate (Gemini Nano Banana API) ──> art/<id>/inbox/*.png                        [needs GEMINI_API_KEY]
   OR human pastes prompts into Gemini/Midjourney by hand
artkit process ──> art/<id>/out/*.png, manifest.json, review.html                         [deterministic]
human opens review.html, regenerates bad images one by one, then: artkit approve <id> --reviewer NAME
```
Shared assets (role portraits for cats and dogs, four collapse scenes, four meter icons) use the id `shared`
and are made once.

**When to run art:** after an episode validates and is ready for human review (or when re-shipping an approved
episode that has no `art/<id>/out/manifest.json` with `review.status: approved`). Episode JSON can ship with
procedural fallbacks; generated art is not a validator gate. Cast portraits (alive / fallen / turned variants)
are required for the roster rule in §12.3 once M11 is live — until then procedural portraits satisfy it.

### 13.2 Rules
- Prompts are built from `art/style-block.md`, `art/palette.json` (hex list), `art/negative.md`, the episode's
  `direction.json` and reference images in `art/refs/` (text-free renders of the target look). Never hand-edit
  generated prompts; edit the direction or the style block and re-run `plan`.
- `plan` refuses to run if `direction.json` contains any word from the banned lists or from the episode's
  `reveal.factionMap`, `reveal.companionMap` or `reveal.realEvent`. Image prompts are in-world only.
- Portraits are generated as a sheet on flat magenta. `process` extracts the figures by connected components,
  orders them top-to-bottom, left-to-right, downscales with BOX filtering, snaps to the palette, adds the
  outline, and derives `alive`, `fallen` (desaturated, moon badge) and `turned` (rival-colour outline, "!" badge)
  from one image so identity is guaranteed to match. If the figure count differs from the expected count the
  asset FAILS with a message; nothing is guessed.
- Scenes: centre-crop to 16:9, BOX-downscale to 320x180, snap to palette, despeckle isolated pixels.
- Checks written to `manifest.json` and `review.html` (thresholds in `art/checks.json`): style drift (distance of the
  raw image from the palette), title zone calm (key art), lower third calm (den), scenes not near-duplicates,
  portrait framing and colour count, cast members distinct from each other, source aspect ratio.
- Automatic checks cannot see text in the image, wrong geography, gore or real-world imagery. The human review
  is mandatory. `approve` refuses while any check fails or any image is missing and records reviewer and date.
- `manifest.json` carries `review.status` (`draft`|`approved`), input file hashes and prompt hashes. A changed
  prompt hash makes the asset stale.

### 13.3 Game integration (`game/art.ts`, replaces the procedural portrait path in M9)
- Load `art/<id>/out/manifest.json` if `review.status == "approved"`, else `art/shared/out` for role portraits,
  else fall back to the existing procedural sprites. The game must run with zero generated art.
- Companion portrait: `portraits[<id>].alive|fallen|turned` shown on the card, in the roster strip, on the
  fall screen (alive -> fallen) and betrayal screen (alive -> turned). Roles without a companion use the shared
  role portrait for the player's species. A companion's portrait never changes between turns.
- Key art on the start screen with the title drawn in the pixel font in the upper-left; den as the play
  background; one scene per non-collapse ending; shared collapse scene per meter.
- New optional episode field `intro.map`: a one-sentence geography statement, shown in the briefing and used as
  `geography` in `direction.json`. The validator CANNOT check physical consistency (§12.9); the autopilot's Claude
  critic flags cards that contradict `intro.map` as warnings for the human reviewer (§17.2, layer 7).
- Honest status: thresholds in `art/checks.json` are untuned. They were checked only against simulated degraded
  output (blur, noise, JPEG, WebP), not a real model. Calibrate after the first real batch and expect to
  adjust the style block and `keyTolerance`.

### 13.4 Gemini Nano Banana generate step (API)
Smoke test: `python tools/art/nano_banana_smoke.py` (writes `art/_scratch/nano-banana/`, gitignored).
Production path: `python tools/art/artkit.py generate <id>` reads each prompt under `art/<id>/prompts/`,
calls Gemini **Nano Banana** (`gemini-nano-banana-2.1`, fallback `gemini-2.5-flash-image`) with
`GEMINI_API_KEY` from repo-root `.env`, attaches listed `art/refs/` images, and saves into `art/<id>/inbox/`.
Uses `google-genai` `models.generate_content` with IMAGE modality (the Interactions API is experimental).
Never call Gemini from the browser game. Never commit `.env` or `_scratch/`. After generate → `process` →
human review → `approve`. Regenerate one asset by re-running generate for that prompt name only.
Later: per-image seeds; a vision pass that flags text/gore as warnings (never replaces human review).

### 13.5 Changes after the first real Nano Banana output (2026-11-28)
Seen in `art/_scratch/nano-banana/`: quality far above the concept renders and palette snapping keeps it
(style drift 8 and 17, warn is 28), but: the key art came back 4:3 and the centre crop cut the moon; the boulders
sat above the river instead of above the other camp, and the den showed a sea (the smoke prompts were
hand-written and bypassed `direction.json`); the "chest-up" portrait came back full body, so at 32×32 the face is
about 8 pixels. Changes:
- `generate` sets the aspect ratio in the request (`ImageConfig(aspect_ratio=…)`). `process` FAILS a scene whose
  source is off the target aspect by more than 12%, and `generate` retries that asset once.
- Portraits are generated ONE per call on flat magenta (not sheets). Extraction then always expects one figure.
- Portrait size 48×48 (was 32). `process` warns when the figure's height/width > 1.4 ("full body, want
  head and shoulders") and crops to the top 65% of the figure before scaling.
- The smoke test runs on prompts produced by `plan` (never hand-written prompts), so it exercises the guardrails.
- After `generate`, a **vision critic** (Claude, §17.2 layer 8) answers fixed yes/no questions per image: any text or
  letters? any blood, injury or weapon? real flag or landmark? and per scene the geography questions from
  `direction.json` (e.g. "Are the boulders directly above a camp on the other side of the river?"). Answers go
  into `manifest.checks` as warnings. They never replace the human review.

---

## 14. Player names (arcade profiles; v0.3)

Goal: several kids share one machine; each picks a short name and gets their own saves and records.

- Name = 3 to 6 characters, A-Z and 0-9, entered arcade style on the first screen: six pixel slots (up = next letter, A→B), up/down
  (or typing) to set each character, Enter to confirm. A shorter name (3+) is allowed by leaving the trailing slots blank. Uppercase only. Names are not secret and are not authenticated.
- Start screen is "Who is playing?": the existing names as tiles (up to 8, most recently played first) plus
  "New player". "Switch player" is always available from the menu and from the pause/leave dialog. Deleting a
  profile needs a hold-to-confirm and removes all of its saves.
- Storage (localStorage, prefix `clanfall:v2:`): `players` (ordered list), `p:<NAME>:best:<episodeId>`,
  `p:<NAME>:save:<episodeId>`, `p:<NAME>:prefs` (difficulty, hints). Existing `clanfall:` v1 keys are ignored and
  left in place; no migration (only playtest data exists).
- sessionStorage (`clanfall:v2:session`) holds only who is playing in this tab and the current screen, so a
  page reload returns to the same player and screen, and closing the tab returns to "Who is playing?". Saves
  themselves stay in localStorage and survive.
- `game/storage.ts` takes the current player from one module-level function, never from a parameter scattered
  through the UI; every read and write is namespaced by it. Unit-test that two players with the same episode do not
  see each other's saves, bests, prefs or collapsed flags.
- Records (SPEC §12.6) become per-player. Optional, lower priority: a "Records" screen listing every name's best per
  episode, which the kids will want for arguing.
- Known limits, accepted: two children typing the same name share a profile; clearing browser data or using a
  private window loses everything; no profanity filter (names are 3-6 characters, on a family machine);
  no PIN. Add "Export/Import profile (JSON)" only if data loss actually happens.

---

## 15. Tutorial episode and easy mode (v0.3)

Design document: `docs/superpowers/specs/2026-11-28-tutorial-design.md` (v2 APPROVED 2026-11-28; original situation because the game will be published).
Summary: an eight-turn tutorial episode with an ORIGINAL situation (a hungry winter, a vanishing prey store, a
deputy trading it away in secret) where the obvious move is not the best one, plus an easy
difficulty setting, `obvious` flags (was `canon`), `lesson`/`why` text, a `story` reveal and new validator checks. No book,
character or clan name may appear anywhere in the game, prompts or reveal (checked against `pipeline/ip-names.txt`).

---

## 16. Cast, persona visibility and fun (v0.4)

Goal: the published game is fun for 8–14-year-olds and its value is obvious within one episode.

### 16.1 Every key persona has a face
- `Faction.leader?: { name: string; look: string; blurb: string }`. Every non-player faction in a new
  episode has one (validator: required for new episodes, optional for the three existing ones until edited). Rival
  leaders are the most important characters in most episodes; they get a generated portrait (§13), appear in the
  briefing's "Other clans" row, next to their clan's mood in the roster strip, and on cards where
  `speaker` is that faction's leader (`speakerLeader: factionId`).
- **The player's leader.** On first play each profile (§14) picks a leader look from six generated cat portraits
  (`art/shared`: `leaders-cat-1…6`). It appears in the briefing, at the left of the den scene, and on the
  endings. Stored in `p:<NAME>:prefs.leaderLook`. The kids pick themselves; no extra content per episode.
- A portrait's identity never changes inside an episode; only alive / fallen / turned variants.

### 16.2 Choices are readable
- **Hints** (profile pref, default ON for easy, OFF for normal): each choice shows small icons for the meters,
  clans and companions it touches, never the amount or direction. Computed from the choice's `effects`, so no
  extra authoring. The tutorial always shows hints.
- After a choice, the changed meters pulse once and the roster updates (§12.3 rules unchanged).

### 16.3 The reveal is a game
- **"Who was who?"** before the history text: the in-world portraits (companions and faction leaders) on the left,
  real names on the right (`reveal.companionMap`, `reveal.factionMap`), the player matches them. Score shown, no
  penalty. Then the normal reveal. Recorded per profile.
- **Your path vs history** (§12.6) stays.

### 16.4 Run log and feedback (evidence for the article, local only)
- A run is `{episodeId, episodeHash, seed, difficulty, choices[], endingId, turnsReached, quizScore, fun}`.
  The engine is deterministic, so the run replays exactly. Stored per profile, last 50 runs.
- At the end of the ending screen: one tap "Was this fun?" (three faces). Stored in the run.
- "Export my runs (JSON)" in the Records screen. Nothing is ever sent anywhere (§18).
- `npm run replay -- runs.json` replays exported runs through the engine and prints the summary table.

---

## 17. Autopilot: automatic, guardrailed episode generation (v0.4)

Goal: one command turns a topic into a reviewable episode with art, with every step bounded by checks and
recorded, so the article can report pass rates, repair rounds, cost and rejection reasons from real data.

### 17.1 Shape
`npm run episode -- <topicId> [--max-usd 5] [--resume]` runs `pipeline/autopilot.ts`, a plain TypeScript state
machine. The orchestration is code; models are called only inside steps.
```
topic gate → ground → brief → allegorize → validate ⇄ repair (≤4) → critics → review sheet
          → art direction → artkit plan → artkit generate (Gemini) → artkit process → vision critic
          → STOP at human gates (episode approve, art approve)
```
- Text steps: Claude through `pipeline/llm.ts` (`ClaudeProvider`, Anthropic SDK, `ANTHROPIC_API_KEY` in `.env`,
  model id in `pipeline/models.json`). Image steps: `python tools/art/artkit.py generate` (Gemini, `GEMINI_API_KEY`).
  Image critic: Claude with image input. Using a different model to judge the images is deliberate.
- Each step: JSON in, JSON out, validated against a zod schema; on schema failure one retry with the errors, then stop.
- Steps are cached by input hash; `--resume` continues after the last good step. Never writes to
  `episodes/approved/` or sets any `review.status`.
- Adds dependency `@anthropic-ai/sdk` (approved by this section; AGENTS.md "ask first" satisfied).

### 17.2 Guardrail layers (each must be a named check in code and in the ledger)
1. **Topic gate:** topic in `topics.json`, resolved ≥25 years, not banned in `sides-policy.json`, `playerSide` set
   and, if overridden, signed by an operator. The autopilot never chooses a side.
2. **Grounding only:** `ground.ts` stores sources as numbered passages (`pipeline/grounding/<topic>/passages.json`,
   with URL and licence). The brief must cite passage ids for every fact.
3. **Reveal citation check (deterministic):** every `reveal` sentence carries `cite: string[]`; every year,
   number and proper name in it must appear verbatim in a cited passage. Fail otherwise.
4. **Structure:** zod schema (§3) and companion and side rules (§2.9, §12.4, §12.10).
5. **Words:** `banned.txt`, `banned-anywhere.txt`, `ip-names.txt`, and reveal names banned from in-world text.
6. **Balance:** simulator thresholds (§5) unchanged; never loosened by the autopilot.
7. **Critics (Claude, warnings only):** geography vs `intro.map` (§12.9), suicide or self-harm inside the window,
   gore, reading level (target ages 10–12), spoilers in intro blurbs.
8. **Art:** in-world prompt filter (§13.2), automatic image checks, vision critic (§13.5).
9. **Human gates:** episode approval, art approval, side override. Nothing ships without all three recorded.

### 17.3 Ledger (public, the article's data)
`pipeline/runs/<topicId>/<ISO-time>.json`: per step `{step, model, promptHash, inputHash, outputHash, tokensIn,
tokensOut, usd, ms, result, errors[], warnings[]}`; repair rounds with the validator errors each fixed; critic
answers; images generated, retried, failed; human gate outcomes added later by `approve` commands. No keys, no raw
API responses. `npm run ledger:stats` prints a Markdown table across all runs: per step pass rate, mean repair
rounds, cost and time per episode, top rejection reasons. Commit the ledger.

### 17.4 Budget and safety
`--max-usd` (default 5) stops before a step that would exceed it (estimated from token counts and
`models.json` prices; images counted at a fixed price). Max 3 image retries per asset. The autopilot runs on
the operator's machine only, never in CI.

---

## 18. Publishing (GitHub Pages, no backend; v0.4)

- **Build:** Vite static build, `base` from `VITE_BASE` (repo name). Deployed by a GitHub Actions workflow on
  push to `main`. The repo must be initialised with git first (it is not yet).
- **What ships:** only episodes with `review.status: "approved"` and an approver in `operators`. Art only from
  manifests with `review.status: "approved"`; otherwise procedural fallback. `art/*/inbox`, `_scratch`, `.env`
  never.
- **CI gates (block deploy):** test, typecheck, lint, validate all shipped episodes; banned and IP word scan of
  every string in `dist/`; no `http(s)://` in `dist/` JS except a short allowlist (Wikipedia source links,
  article link, repo link); bundle size budget (≤ 15 MB incl. art); every shipped companion and faction leader
  has an approved portrait or a procedural one.
- **About screen:** what the game is; for parents: ages 8–14, deals with conflict, death and betrayal, no gore;
  "every episode is a true story told with animals"; how it was made (Claude drafts text, Gemini draws, people
  review, link to the article and repo); privacy: no accounts, no tracking, no cookies, saves stay in this
  browser.
- **Credits and licences:** code MIT. Episode text and reveals CC BY-SA 4.0 because they derive from Wikipedia
  (each reveal lists its source articles with links, as `reveal.sources` already does). Generated images: state
  that they are AI-generated (Google Gemini) and processed by `artkit`. Self-hosted font licence included.
  Commit `pipeline/grounding/` (remove it from `.gitignore`) with attribution, so the citation check is auditable.
- **Kids' data:** profiles and run logs stay in localStorage; nothing about the players appears in the article
  unless exported and chosen by the operator.
