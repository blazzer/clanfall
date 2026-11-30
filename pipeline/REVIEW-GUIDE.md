# Review guide: 7 draft episodes (29 Nov 2026)

These are for Stan. Agents drafted them; only a person can approve one.

**To play a draft:** open the dev server at http://localhost:5177.

**To approve a draft:** run this from `pipeline-wt/`. Substitute your own name.

    npm run approve -- <episodeId> --reviewer "Stan"

`approve` refuses to run if any of these are true:
- the draft has validator errors;
- any of the 3 judge reports is stale;
- the reviewer name looks like a bot;
- `CLANFALL_AGENT` is set in your shell.

It moves `episodes/draft/<id>.json` to `episodes/approved/` and stamps the review.

**Every draft currently has:**
- 0 validator errors;
- fresh judge reports;
- placeholder art. `art/<id>/out/manifest.json` is marked `complete: false` and reuses older episodes' images. The real image prompts are in `art/<id>/prompts/`.

You can approve with placeholder art, but the art pass is still open.

| id | real event | player side | random / history survival | best vs history |
|---|---|---|---|---|
| costly-win | Pyrrhic War | Epirus (Pyrrhus) | 0.585 / 1.0 | +113% |
| council-splits | Great Compromise, 1787 | Connecticut (Roger Sherman) | 0.515 / 1.0 | +23% |
| cut-off-den | Berlin Blockade and Airlift | Western Allies / West Berlin | 0.515 / 0.875 | +21% |
| great-flotilla | Spanish Armada | England (Elizabeth I) | 0.58 / 0.96 | +82% |
| high-crossing | Hannibal crosses the Alps | Carthage (Hannibal) | 0.405 / 1.0 | +35% |
| trapped-palace | Siege of Alexandria | Caesar | 0.57 / 1.0 | +13% |
| walls-within-walls | Siege of Alesia | Gallic coalition (Vercingetorix) | 0.43 / 0.995 | +17% |

---

## costly-win: "A Costly Win"
- **What happens:** The Crag Clan sails over to help Gulf-Shore against huge Spring-Hollow. You win every fight, but each win costs fighters and friends.
- **What it teaches:** a "Pyrrhic victory". Stopping, making peace and keeping friends (river-peace, +30) beats winning one more battle.
- **Mechanic:** victories drain your strength. Diplomacy pays back later.
- **Side:** Epirus.
- **Open decisions:**
  - Confirm the side.
  - Art.
  - The thin-pool warning is now fixed: four calm everyday cards fill the quiet turns, so the turn counter no longer jumps.

`npm run approve -- costly-win --reviewer "Stan"`

## council-splits: "The Council Splits"
- **What happens:** After a long war, the dens meet to fix their weak League. Big dens want votes by size; tiny dens want one vote each.
- **What it teaches:** compromise. The two-house middle path passes, and winning wide support (wide-yes, +75) beats history's one-vote squeaker.
- **Mechanic:** count the votes. Support from each bloc is tracked separately; pleasing one side costs you with the other.
- **Side:** the Connecticut delegation (Roger Sherman), the compromisers.
- **Content flag: decided by Stan on 29 Nov 2026 (23:51 Mountain).** He kept the one honest reveal sentence: "The deal also had an unfair part, the Three-Fifths Compromise, about counting enslaved people."
  - It is recorded as a reviewed exception in `pipeline/content-exceptions.json`, naming Stan, the date and the exact sentence.
  - The brief gate now passes for topic `great-compromise` only, with a `brief.contentException` warning.
  - Any other flag, and the general SPEC §10 slavery exclusion, still stop the pipeline. A test checks that the sentence is still in the reveal.
- **Open decisions:**
  - Confirm the side.
  - Art. The placeholder reuses caesar-4-ides council scenes.

`npm run approve -- council-splits --reviewer "Stan"`

## cut-off-den: "The Cut-Off Den"
- **What happens:** Bear-Hill blocks every road into Ring-Den, a den you promised to protect. You must keep it fed without starting a war.
- **What it teaches:** the Berlin Airlift. Patience and organisation beat force, and kindness even to the other side's villages pays off (friends-over-fence, +55).
- **Mechanic:** build a supply system. Organising early pays every later turn; forcing the road warns you first, then can start a war.
- **Side:** the Western Allies / West Berlin.
- **Open decisions:**
  - Confirm the side.
  - Art.
  - History survival is the lowest of the set (0.875). It passes the 0.8 limit.

`npm run approve -- cut-off-den --reviewer "Stan"`

## great-flotilla: "The Great Flotilla"
- **What happens:** A giant clan sails its rafts toward your small shore to pick up the Marsh Army and land it. You have to keep the two enemies apart.
- **What it teaches:** the Spanish Armada. Warning fires, fighting from a distance, and then paying the sailors who saved you (sailors-chest, +45; in history they went unpaid).
- **Mechanic:** keep two enemies apart. Beacons decide whether you see them in time; burning rafts or helping Flat-Water stop the armies from joining.
- **Side:** England.
- **Play-test fixes, re-checked with scripted runs** (`scripts/play-sequence.ts`, 200 seeds each):
  - Reckless path (raid, grab the prize, send Watch-Eye alone, attack the crescent): it never reaches the best ending; every run collapses. Most runs show a warning card first.
  - Caring path: The Sailors' Thanks in 178 of 200 runs.
  - Of its 22 PREY collapses, 14 showed the warning card first. Warning cards are only picked by chance, so a few runs still collapse unwarned. Raising their weight further made random play too easy.
- **Open decisions:**
  - Confirm the side.
  - Art.

`npm run approve -- great-flotilla --reviewer "Stan"`

## high-crossing: "The High Crossing"
- **What happens:** Everyone expects the Sun-Coast Clan to attack Stone-Den by sea. Instead you march the long way, with elephants, over a river and snowy mountains.
- **What it teaches:** Hannibal crossing the Alps. Treating the clans on the road fairly makes every later step easier (friends-below, +38).
- **Mechanic:** friends on the road. The mountains take food and strength every step. Cannae and later events are left out on purpose.
- **Side:** Carthage (Hannibal).
- **Open decisions:**
  - Confirm the side (Carthage is the invader here).
  - Art. The direction asks for elephants; the placeholders are winter scenes.

`npm run approve -- high-crossing --reviewer "Stan"`

## trapped-palace: "The Sunlit Palace"
- **What happens:** Your little band is stuck in a foreign palace while a kit-leader and his big sister fight over the throne.
- **What it teaches:** the Siege of Alexandria. Generosity backed by a guarantee pays off (shared-city, +40). Blind trust, such as freeing the kit-leader, backfires as it did in history.
- **Mechanic:** kindness with a guarantee.
- **Side:** Caesar.
- **Open decisions:**
  - Confirm the side.
  - Art.
  - Best beats history by the smallest margin of the set (+13%). It passes the 10% minimum.

`npm run approve -- trapped-palace --reviewer "Stan"`

## walls-within-walls: "Walls Within Walls"
- **What happens:** The clans finally unite and choose you to lead them. Now you are trapped in a walled den while Stone-Den's huge war-band waits outside, and help may or may not come.
- **What it teaches:** the Siege of Alesia. The cats inside and outside must strike together, and preparation is what makes the breakout possible (broke-out, +40).
- **Mechanic:** coordinate inside and outside. Your kindness to Proud-Oak comes back as hidden grain.
- **Side:** the Gallic coalition (Vercingetorix). You asked for "Caesar in Gaul"; this is that story told from the Gauls' side.
- **Open decisions:**
  - Confirm the side, or ask for a Roman-side version.
  - Art.

`npm run approve -- walls-within-walls --reviewer "Stan"`

---

### For all drafts
- **Stay-in-character proofread (30 Nov):** a new guard flags real-world words in player text (`npm run proofread -- --all`) and suggests the cat-world word from `pipeline/glossary.json`. It found 127 hits in 5 drafts and none in the 4 approved episodes: 125 were auto-fixed and 2 were reworded by hand. All are fixed. Please skim them:
  - **trapped-palace:** "boy-king" → "kit-leader" (33 strings), "king"/"queen" → "clan-leader"/"leader" (ending titles are now "The Sunlit Leader" and "Peace Without a Leader"), "city" → "big den" ("Two Rulers, One Big Den"; the name "Sunlit City" is kept), "army" → "war-band", "soldiers" → "warriors", "ships" → "boats", "his people" → "his cats". The intro glossary's "king"/"queen" entries became one "kit-leader" entry. One choice label was shortened to stay under 8 words ("Offer the kit-leader half the big den"), and the Little-Star card was split into shorter sentences to stay under reading grade 5.5.
  - **great-flotilla:** "Marsh Army" → "Marsh War-band" (the faction name and everywhere it appears), "Your people" → "Your cats", "no big empire" → "no great clan-lands".
  - **high-crossing, walls-within-walls:** "army" → "war-band".
  - **cut-off-den:** the shell-money glossary line now says "trade-shells" instead of "money".
  - **Coming-soon card** (`episodes/upcoming.json`, walls-within-walls): "huge army" → "huge war-band".
  - **Approved episodes:** no changes needed. On approved episodes this check is now an error, so a stray word cannot ship.
  - **Map polish:** the intro maps of costly-win, trapped-palace and walls-within-walls were long semicolon chains of 34 to 41 words. Each is now 4 short sentences, and one trapped-palace card sentence was split too.
  - **For you to decide (not changed):** high-crossing has elephants, cattle and a "hut" with a "family of mountain cats". Animals are in-world, but tell us if the elephants feel off.
  - Judge reports for the 5 changed drafts were re-recorded after a line-by-line read of the diff (word swaps only).
- **Turn counter:** turns with no story beat and no eligible everyday card are skipped by design, which can make the counter jump. The validator now warns about this (`pool.thin`), and every draft has been filled to avoid it.
- **Blind runs (30 Nov):** `npm run blind-stats` measures random clicking and always tapping the top button. Random play reaches the best ending 0–14% of the time and survives 23–59% of runs; the survival range is the validator window, so kids are not walled off. Before this fix, the top button was usually the historical choice. Always tapping it survived 100% of runs in 3 episodes and reached the best ending 76% of the time in cut-off-den. The game now shuffles each card's choices per run (seeded and stable on rewind), so top-button tapping is no better than random. The new `blind.bestEnding` warning (cap 15%) flags only **marsh-withdrawal** (approved, ~16%). It has not been rebalanced; that is your call.
- **Before approving several at once:** run `npm run validate` and `npm test`.

---

## Before publishing (Stan's decisions)
1. **itch page title.** Suggested: **Clanfall**.
2. **"Coming soon" cards.** `episodes/upcoming.json` is public and includes draft titles and taglines, for example "The Cut-Off Den". Keep the cards, trim them to approved or near-final episodes, or hide them until launch?
3. **Deploys.** The GitHub Pages workflow watches `main`, so anything merged to `main` is published. Merge `pipeline` / `improvements` only when you are ready for that.
4. **AI-content disclosure for itch.** This is a draft for you to edit:

   > Clanfall was built with AI assistance under human direction. Episode text is drafted by Claude from cited sources, then validated and approved by a person. Pictures are drawn by Google Gemini, processed by artkit, and reviewed by a person before they ship. The running game does not call an AI and does not need a network connection to play.

   Before you publish, check that it matches what ships. At the moment every draft uses placeholder art reused from older episodes.
