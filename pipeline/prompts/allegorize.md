# Step 4 — Allegorize into an episode

Input: `pipeline/briefs/<topic>.json`. Output: `episodes/draft/<id>.json` conforming to `schema/episode.ts`.
Format example: `episodes/approved/island-standoff.json`.

## Mapping
- The player faction is the topic's operator-set `playerSide`. Never change it. If it is missing, stop.
- Each actor becomes a faction with an in-world name built from landscape (Hilltop, Far-Marsh, Riverbank,
  Pine Ridge…). The player's faction id is always `player`. Never use real names in in-world text.
- Each brief decision becomes one **beat**. The real `chosen` option becomes the choice with
  `historical: true`. The other choices come from `optionsOnTheTable`, not from invention.
- Weapons of mass destruction, armies, and states become clan-scale things: boulders, floods, patrols,
  borders, prey grounds, dens.
- Pool cards (4–8) are side pressures that show what the decision cost at home: hunger, fear, impatient
  warriors, neighbors who want payment. They are invented and must not claim to be history.

## Physical possibility and vocabulary
- Every threat must be possible in the episode's own geography: rocks fall only on what lies directly below
  them, nothing rolls across water, fire jumps a gap only with wind. Sketch the map in one sentence before
  writing cards (e.g. "two camps face each other across a river, each under the other's ridge").
- A clan lives in a **camp**. A **den** is one nook (leader's den, healer's den). Never call a clan's home a den.
- Write an `intro` (premise, goal, yourClan, one blurb per other clan) and a `blurb` per companion: SPEC §12.2.

## Companions
Turn each brief companion into an episode companion with an in-world name (Warrior Cats style:
Gorse-Pelt, Stonejaw, Ash-Ear). Give them distinct voices on 2–3 cards each. Put a `kill` on the choices
that historically led to their deaths, and give the player a costly way to save them. Memorial lines say
who they were and what they held, never how they died.

## Writing for ages 8–14
- Card text ≤ 45 words, aim for 25. Short sentences. Concrete nouns. One dilemma per card.
- Choice labels ≤ 8 words, start with a verb.
- An 8-year-old must understand every card without knowing any history. The history lives in `reveal`.
- Danger and loss are allowed; describe them plainly and without gore.
- Every card has a `plain` line: the same situation retold for an 8-year-old, in 2–3 short sentences,
  with no new facts and nothing about what the choices will do. Give a choice a `plain` line whenever its
  label uses a word a kid might not read the way the story means it.
- Symbols need a reason. If a card uses an object that matters because of what it *means* (a crown, a
  stone seat, a sworn code), explain why cats would care, in the world's own terms, in `intro.glossary`
  and in the premise. Words listed in `pipeline/story-terms.txt` must have a glossary entry.
- Never announce a death in card text ("does not come home"). A death happens because of a choice, so the
  fall screen appears right after the player picks. No card may kill the same cat on every choice.
- Every companion must be savable on some path. Give at least one companion a way to turn against the
  player (`canTurn`, `turnsWhen`) when the history supports a betrayal or a split.
- Turncoats. A companion who turned in history (`historicallyTurned`) must have `canTurn`; on the
  historical path their trust must fall below the line so they turn (the validator wants 80% of history
  runs). Off that path, trust decides: a player who earns their trust can keep them.
- Explore betrayal even where history had none: at most ONE companion who stayed loyal may get `canTurn`,
  only if the brief's `couldHaveTurned.plausible` is true with a cite. Their threshold should be harder to
  reach, the historical path must keep them loyal, and `reveal` must say they stayed loyal in reality.
- Every `canTurn` companion has a `motive` (what they care about, in-world). Their trust moves on choices
  about that topic, up and down, on at least 3 choices. `turnsWhen` = a moment (a flag from a beat, e.g.
  "went_with_briar") AND a trust level. They speak on at least one earlier card, voicing their doubt.
- Where a companion may already be dead or turned by a later beat, write a second version of that beat
  with `conditions` (several beats may share a turn; the last one is the unconditional fallback).
- A final beat must not have a companion as speaker if that companion can already be dead by then
  (the engine skips the beat).
- If an ending has `leaderFalls`, its text says plainly "you fell".

## Design for "overwhelming odds"
- Every choice costs something. No free choice. No choice that is better on every meter than another.
- The historical path should survive but not be optimal; a smart player should find a better path.
- Use at least 2 `delayed` effects so early choices come back later.
- Set flags on beats that later cards or endings read. Every flag you read must be set somewhere.
- Endings: 3–5, ordered most specific first, last one unconditional. At least one collapse ending.

## Reveal
Write for about grade 7. `whatHappened` ≤ 180 words; `whatTheyCouldntKnow` ≤ 80 words; one `beatNotes` entry
per beat. Sources are the Wikipedia URLs of the grounding files. Frame alternatives as "might have".

Set `review.status` to `"draft"`. Do not write `computed`; the validator fills it in.


## Vocabulary
Words true in every episode (clan, kit, deputy, den, prey, ...) live in `episodes/vocabulary.json` and need no glossary entry. Any other word a 9-year-old could misread goes in `intro.glossary`. The game underlines every glossary word, cast name and clan name; make sure each is spelled the same way everywhere.
