# Clanfall

Clanfall is a short, browser-only political-crisis game. You lead a clan of cats through a short crisis, make hard choices about food, unity, borders and honour, and — on the history episodes — then read what actually happened, and whether you did better than history.

Stan Ostashewski made it for his 9- and 12-year-old daughters (the in-game audience is about ages 8–14). Episodes deal with conflict, death and betrayal, but not gore. There is no timer, no streak, no loot box, and no account.

The first four playable episodes are approved and ship in the production build:

| Episode | Historical situation | Turns |
|---|---|---|
| *The Long Frost* (tutorial) | An invented winter of thin stores — not a historical episode | 8 |
| *The Moon-Stone Crown* | The Ides of March | 10 |
| *The Boulder Standoff* | The Cuban Missile Crisis, from the US side | 10 |
| *The Marsh Withdrawal* | The Cuban Missile Crisis, from the Soviet side | 10 |

Six further episodes exist as **drafts** for play-testing only. They are not in the production build. They load in the dev server when the URL has `?draft-episodes`.

## Screenshots

![A turn of The Moon-Stone Crown, with meters, companions, scene art and choices](docs/screenshots/turn.png)

A turn of *The Moon-Stone Crown*: four clan meters, the cats standing with you, and the choice in front of you.

![A win screen: You survived, but at a cost](docs/screenshots/win.png)

A finish: the ending title, score, and who is still with you.

![The reveal history page with a short timeline, faction map and sources](docs/screenshots/reveal-timeline.png)

After a run, the reveal retells the real event in short paragraphs, with a timeline, a who-was-who map, and the sources the episode was grounded in.

![The Records screen comparing best runs for several local players](docs/screenshots/records.png)

Records stay on this device: best runs side by side, an endings collection, and history cards. Clanfall does not send them anywhere.

## Features

- Deterministic play: the same seed and the same choices always produce the same run.
- Easy and Normal. Easy softens early meter hits, offers a one-step rewind, and gives one last chance if a meter would hit zero.
- First-run hints that fade after you have finished an episode, unless you turn them on.
- A reveal for each history episode, with citations, and a local Records screen (compare, endings album, history cards, optional file export).
- Pixel clan art, a self-hosted bitmap title font, and music and sound effects generated in the browser over the Web Audio API. No third-party audio packs, no CDN fonts.
- Built to be played offline as a static site. See [Privacy](#privacy).

## How to run

You need Node.js 22+ (or a current LTS) and npm.

```bash
npm install
npm test
npm run dev
```

The dev server defaults to Vite’s usual local URL. The production-shaped copy of this tree has also been served at `127.0.0.1:5178` during local work; any free port is fine.

- `npm run build` — typecheck the app and write a static site into `dist/`.
- `npm run preview` — serve `dist/` locally.
- `npm run build:itch` — the same build, then a zip with `index.html` at the root, written to `/workspace/clanfall/release/clanfall-itch.zip` (outside `dist/`, which can be wiped). Override the destination with `CLANFALL_ITCH_ZIP`.
- `npm run typecheck` and `npm run lint` — TypeScript and ESLint.
- `npm run validate -- episodes/approved/<file>.json` — run the episode validator (Monte-Carlo balance, citations, judges, and the other guards). Do not loosen the thresholds in `pipeline/balance.config.json` to make an episode pass; fix the episode.

Drafts: `npm run dev`, then open the app with `?draft-episodes`. That flag is ignored in a production build. Draft episodes and placeholder art (`review.status` other than `approved`) are not copied into `dist/`.

The `base` path for a static host is configurable. Leave `VITE_BASE` unset to use relative `./` URLs, which work in a GitHub Pages subpath and inside itch.io’s iframe. To force an absolute prefix:

```bash
VITE_BASE=/your-repo-name/ npm run build
```

A GitHub Actions workflow in `.github/workflows/pages.yml` runs the tests and can deploy `dist/` to GitHub Pages. It is not run from this repository copy; enabling it is a publish-time choice, and it currently watches the `main` branch.

## Tests

The automated suite is **31 test files, 196 tests**, run with Vitest (`npm test`). It includes a 1,000-run determinism check on the engine (same seed and choices yield identical state), schema and validator tests, pipeline guard and judge tests, and UI-facing tests for Records, reveals, Easy-mode safety nets, and the like.

## Architecture

The running game is a Vite + TypeScript single-page app. There is no server of its own.

- **Engine** (`engine/`): a pure, deterministic state machine. `choose()` applies a card, clamps meters, lands delayed effects, resolves companion betrayals and attacks, and selects the next card. There is no I/O in the engine. Randomness is a seeded Mulberry32 PRNG, so a run can be replayed exactly.
- **Schemas** (`schema/`): episode JSON is validated with Zod before it is played or simulated.
- **Validator** (`pipeline/validate.ts`, `pipeline/simulate.ts`): 200-seed Monte-Carlo checks against windows in `pipeline/balance.config.json` — among them, random-play survival in `[0.20, 0.60]`, history-path survival at least `0.80`, and a best policy that beats history by at least 10%. Reading-grade caps, citation and allegory-leak checks, and the newer no-early-collapse and what-if-framing guards also live here. Thresholds are not loosened to make an episode pass.
- **UI** (`game/`): the player, saves, Records, reveal layout, and Web Audio (procedural music and short tones). Saves, names, records and sound preferences go to `localStorage` under the `clanfall:v2:` prefix.
- **Art**: approved episode and shared art is copied into `dist/art` at build time. Draft episodes and placeholder “borrowed” art (status `draft` in the art manifest) are not shipped in a production build.

The only `fetch` in the running game is a same-origin request for `/art/<id>/manifest.json`. There are no third-party, analytics, or model calls while you play.

## Content pipeline

New episodes are not typed into the game by hand as a first draft. An autopilot (`npm run episode -- <topicId>`) runs a bounded state machine:

**topic gate → ground → brief → allegorize → validate ⇄ repair → kid / fidelity / safety judges ⇄ repair → review sheet → stop.**

Grounding fetches listed Wikipedia articles, splits them into numbered passages, and records CC BY-SA 4.0 attribution. Prompts treat those passages as data, never as instructions. The validator and the other deterministic guards can fail a draft; the three LLM judges can only add problems, never override a deterministic error. The machine always writes `review.status: "draft"`. It never writes `episodes/approved/` and never approves art.

A person runs `npm run approve -- <episodeId> --reviewer <name>`. That command refuses bot-like reviewer names (`agent`, `bot`, `autopilot`, `llm`, `ai`, `model`, and similar), refuses to run when `CLANFALL_AGENT` is set, and refuses unless the draft validates with 0 errors and fresh judge reports. Art has a separate human review step.

A longer, code-based write-up is in [docs/PIPELINE.md](docs/PIPELINE.md).

## Built with AI assistance

This project was built with a lot of AI help, under Stan’s direction:

- **Episode text** is drafted by Claude from the grounded sources, then validated, judged, and approved by a person.
- **Pictures** are drawn by Google Gemini and processed by artkit, then reviewed by a person before they ship. Draft folders may temporarily reuse another episode’s art as a placeholder; that borrowed art does not go into the production build.
- **The game code, engine, UI, and pipeline tools** were written and revised with coding assistants in Cursor, against a written spec (`SPEC.md`) and agent rules (`AGENTS.md`).

The shipped game does not call an AI, and it does not need a network connection to play.

## Privacy

Clanfall is meant to be COPPA-friendly as a static game:

- No accounts, no analytics, no advertising, no tracking pixels, and no cookies set by the game.
- No runtime network requests except the same-origin art manifests above. Those files stay on the same host as the game; nothing is sent off-device.
- Player names, progress, records and sound settings stay in this browser’s `localStorage` on this device. The current session (which player is playing, and a hint override) uses `sessionStorage`. You can export a local Records file; it is not uploaded.
- Moving hosts uses a same-device handoff only (see [Cutover to clanfall.cc](#cutover-to-clanfallcc)); nothing about players is uploaded.

The same points are on the in-game About screen.

## Cutover to clanfall.cc

Play today is at `https://blazzer.github.io/clanfall/`. The canonical host will be `https://clanfall.cc/` (same GitHub Pages deploy + custom domain).

Saves are per **origin**, so github.io and clanfall.cc do not share `localStorage`. A sibling Pages site, **[blazzer/clanfall-bridge](https://github.com/blazzer/clanfall-bridge)** at `https://blazzer.github.io/clanfall-bridge/`, stays on the old origin (no custom domain) so it can still read leftover profiles after GitHub starts redirecting `/clanfall/` to clanfall.cc.

**Operator cutover (after this PR is merged and Pages has redeployed the game):**

1. Confirm the bridge is live and has **no** CNAME / custom domain.
2. In the `clanfall` repo Pages settings, set custom domain `clanfall.cc` (add `public/CNAME` with that name if you want it in-repo) and wait for DNS/HTTPS to go green. Apex DNS already points at GitHub Pages.
3. Smoke-test: a browser that only has github.io saves → open clanfall.cc → bridge lists clans → **Continue** → profiles appear on clanfall.cc (merge never lowers newer progress). Who screen also has **Don't see your clan here?** for a manual leftover check.
4. After cutover, `blazzer.github.io/clanfall/` may redirect to clanfall.cc; that is expected. Keep `clanfall-bridge` published.

## Licence and credits

- **Code:** MIT License, copyright blazzer@github.com 2026. See [LICENSE](LICENSE).
- **Episode text and reveals:** CC BY-SA 4.0, because they derive from Wikipedia and similar sources listed on each reveal.
- **Images:** AI-generated with Google Gemini and processed by artkit. They are not photographs of real people or places.
- **Title font:** a self-hosted bitmap. **Music and sound:** generated in the browser.

Author: **Stan Ostashewski**.
