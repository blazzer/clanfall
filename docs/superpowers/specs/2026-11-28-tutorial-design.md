# Tutorial episode and easy mode: short design (v2)

Status: APPROVED by Stan (2026-11-28, v2). v1 (approved earlier the same day) borrowed the situation of a popular
cat-clan book series; v2 uses an original situation because the game will be published. Mechanics,
easy mode and validator checks are unchanged except `canon` becomes `obvious`.

## Intent
A first episode that teaches every mechanic, is rooted in a real crisis (a traitor, a death, a possible defeat)
and is forgiving. The obvious move a beginner reaches for is offered and is not the best one, which teaches the
game's central lesson (in politics the obvious answer often has a hidden cost) and tests that conditions, costs
and companions really bite.

## Goals
- Teach, in order: the four meters, companions and trust, relations with another clan, a death shown at the
  moment it happens, a betrayal, "your choice has a cost". Every card says what it is for; every option says
  why it matters. Hints always on (SPEC §16.2).
- Easy mode: losing is possible but hard to stumble into.
- A reveal that explains what was really going on and compares the obvious path with the best one.

## Non-goals / anti-goals
- Replay value, seeded variants.
- Any name, plot or scene from an existing book, game or film (checked against `pipeline/ip-names.txt`).
- Anti-goal: a twist that punishes beginners for not knowing something the game never told them. Every clue the
  best path needs is shown on a card before it is needed.

## Situation: "The Long Frost" (original; names provisional)
Late autumn, Oak Clan's camp under the old oaks, Marsh Clan across the stream. The prey store keeps shrinking
and Marsh Clan scent is found near it. The deputy **Sootfang** blames Marsh Clan and pushes for a raid. In truth
Sootfang has been trading the store, a little each night, to Marsh Clan's leader **Reed-Star** in return for
support when he challenges you for leadership. The apprentice **Wren-Paw** saw him one night and is afraid to
speak. Your friend **Lark-Eye** leads the border patrol.

Companions: Wren-Paw (apprentice, witness; trust grows if you protect her), Lark-Eye (friend; does not come
back from the border in turn 4, shown at the moment it happens; no injury detail), Sootfang (deputy; `canTurn`).
Faction leader with a portrait: Reed-Star (Marsh Clan; can become an ally).

## Design (approach B: teach, then twist)
1. Meters explained (first-use callouts). The store is low.
2. Roster and trust explained. Wren-Paw avoids Sootfang; you can ask her why (trust +) or send her to hunt.
3. Relations explained. Marsh scent at the store; options touch relations, strength, food.
4. Lark-Eye's patrol meets Marsh warriors at the stream; Lark-Eye falls. Fall screen and memorial.
5. **Obvious move 1: raid Marsh Clan** to take the prey back and avenge Lark-Eye. Offered with Sootfang
   cheering it. Costs strength and ruins relations, and the store keeps shrinking.
6. **Obvious move 2: banish Sootfang** on suspicion. Without proof it costs honor and unity (his friends follow him)
   and he joins Reed-Star at the border.
7. Best path (clues on cards 2, 3 and 5): earn Wren-Paw's trust so she tells what she saw, then go to Reed-Star
   yourself and offer a fair winter share; the deal with Sootfang falls apart and he is exposed at the clan meeting.
   Sootfang turns if his trust is low when exposed (betrayal screen).
8. Resolution. Endings: collapse by each meter (4), leader falls, "raid and feud" (obvious), "the deputy banished",
   "a fair winter" (best), "clan divided".

## Engine and schema changes
- `difficulty: "easy" | "normal"`. Easy scales negative meter deltas by 0.6 (rounded toward 0), starts meters
  one band higher, and allows ONE rewind of the last turn (snapshot in state). Pure, deterministic. Stored in
  the profile.
- Episode `tutorial: true`: no `historyScore`, no history reveal.
- `obvious: true` on choices: the move a beginner would reach for first.
- `lesson` (card) and `why` (option), shown on first appearance and after the choice.
- Reveal `mode: "story"`: what you chose, what it cost, "what was really going on" (≤ 60 words), and the
  obvious path next to the best path.

## Validator checks (tutorial only)
- The all-obvious path survives on easy and scores below the best path.
- Best policy survives on normal. Random policy survives ≥ 35% on easy and ≤ 20% on normal.
- Every card has `lesson`, every option has `why`; every clue the best path needs appears on a card the player
  sees before the turn that needs it (author lists them in `review.clues`; validator checks reachability).
- No term from `banned-anywhere.txt` or `ip-names.txt` in any text or art prompt.

## Left to the builder
Wording, scaling constants (tune with the simulator), rewind UI.

## Approaches considered
- A. Trap from turn 1: hard to learn from. Rejected.
- **B. Teach, then twist: chosen (v1 approval stands for the approach).**
- C. Seeded variants: deferred.
