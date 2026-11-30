# Faction attacks: simulation and calibration

Rule being tested (from the owner): if a faction is unhappy with the leader, it can attack and kill the leader, whether or not the leader goes to the dramatic moment, unless a friend can protect them. A protector must be alive, not turned, and trusted (>= `minTrust`). If the protector holds but the faction is unhappy, the faction can still attack with lower odds; a second roll gives both fall / only the protector falls / the attack fails. Otherwise "hide" wins.

Tooling: `scripts/sim-attacks.ts <episode> [seeds] [rules.json]` runs the real engine (no overlay). Policies: **random**; **hist** = always the historical choice; **keeper** = always the choice that pleases other clans most; **reactive** = historical until a warning, then the choice that helps the angry clan most; **hide** = historical, then the stay-home choice at the last beat. "Leader falls" counts every ending with `leaderFalls`.

## Verdict
Feasible. The mechanic is in the engine as an opt-in rule per episode, enforced by validator gates (below). Caesar uses it now. It has a real but modest effect there because the history path must keep working; see the trade-off.

## Caesar (500 seeds, rules as shipped)
| policy | leader falls without -> with (by attack) | warned, no attack |
|---|---|---|
| hist | 94% -> 94% (5%) | 82% |
| random | 14% -> 15% (3%) | 64% |
| keeper | 0% -> 0% | 0% |
| reactive | 94% -> 9% (4%) | 84% |
| hide | **0% -> 7%** (7%) | 71% |

Warning to attack: at least 2 turns, mean 7.4. Beat-choice combinations where the leader survives >= 80% without collapse: 63 -> 48 of 729 (the last two beats are alternatives, so the real count is lower).

### The trade-off that set the numbers
The historical path is: strain the senate, go to the meeting with Briar, Briar turns. The validator requires Briar to turn on >= 80% of history-path runs, so an attack must rarely come before the meeting. Moving the first possible attack turn (`fromTurn`) earlier makes hiding more dangerous and the history path less intact:

| fromTurn | hide dies | history path ends by attack before the meeting |
|---|---|---|
| 1 | 29% | 25% |
| 6 | 20% | 16% |
| 8 | 8-12% | 7-11% |
| **9 (shipped)** | **7%** | **5%** (Briar turns 81.5%, gate 80%) |
| 10 | 3% | 0% |

Shipped: `fromTurn: 9`, `unless: went_ides` (a leader who walks into the meeting meets the existing meeting endings; an attack is for those who stay away). To make hiding more dangerous, lower `fromTurn` or raise the odds, and decide whether the history gate may be relaxed. That is a story decision, not a tuning one.

Also: a protector in good standing makes hiding survivable by design (the owner's rule). Hiding with relations badly strained and no protector is what now kills: dead protector, turned Briar, or trust < 50. To make "good standing" real, Storm-Paw's trust now moves with five choices (it never moved before).

## Other episodes (what-if, not applied)
Both missile-crisis episodes start with a rival that is already "cold" (-20, -25). A cold-or-worse trigger kills the leader on the historical path in 55-83% of runs, which rewrites history, so those episodes can only use a hostile-only trigger (`strainedAt: -40`, no cold band):

| episode (hostile-only, 300 seeds) | hist | hide | keeper | random |
|---|---|---|---|---|
| island-standoff (.6/.25) | 0% | 0% | 0% | 0% -> 19% |
| marsh-withdrawal (.4/.15) | 0% -> 7% | 0% -> 7% | 0% | 0% -> 20% |

Not applied: in a standoff of boulders and rafts, nobody attacked the leader in history, so the text needs an owner decision. Run `npx tsx scripts/sim-attacks.ts island-standoff 300 <rules.json>` to try rules. The tutorial (long-frost) is excluded on purpose.

## Gates (validator, episodes with `attacks`)
- `attack.rewritesHistory`: the history path's leader-fall rate may not move more than 20 points.
- `attack.unavoidable`: a player who keeps every clan happy must fall <= 10%.
- `attack.tooLethal`: random play may fall <= 60%.
- `attack.neverArmed` (warning): no random run ever sees a warning.
- Structure (`attack.faction`, `.protector`, `.ending`, `.text`, `.leaderUnclear`, `.warningSpoils`, `.duplicate`).
- `turn.historyPath` (existing) still applies and is the binding one for Caesar.

## Determinism
Attack rolls depend only on seed, turn and rule id, never on the card stream, so adding rules does not change which cards come up.
