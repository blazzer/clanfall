# Step 7 — Art direction (LLM step, before any image is generated)

Input: the approved episode JSON. Output: `art/<episodeId>/direction.json`. A human reads it before any
image is generated; it is the only creative step in the art pipeline.

Write plain scene descriptions. Rules:
- **Geography first.** One sentence that says where every camp, ridge, river and boulder is, and what is
  directly above or below what. The sentence must make every threat in the cards physically possible
  (SPEC §12.9). If you cannot draw it, the episode has a logic problem: stop and report it.
- **In-world only.** Use the clan names and landscape from the episode. Never use a real country, person,
  religion, flag or place name, and never name the real event: the prompt goes to an image model that would
  start drawing real-world imagery. `artkit.py plan` rejects any word from `reveal.factionMap`,
  `reveal.companionMap` or `reveal.realEvent`, and anything on the banned lists.
- **No violence shown.** Loss is shown through absence and aftermath (rubble, a cairn, an empty seat),
  never through injury.
- Clan colours: player blue, first other clan purple, second other clan amber.
- `keyArt` (leave the upper-left sky empty for a title), `den` (lower third calm: a speaker stands there and a
  text card covers the bottom edge), one entry in `endings` for every ending that has no `collapseMeter`,
  one entry in `companions` per companion (species, look in one line, expression).
- Cats for the player clan. Other clans may be dogs; say so in their `look`.

Format: see `art/island-standoff/direction.json`.

## Collapse scenes (play-test note)
Losses currently all show the same shared collapse-honor picture, and kids noticed. When the shared art is next
generated, give each meter its own collapse scene (empty food stores, a clan splitting up, broken walls, a leader
nobody follows), and let an episode override a collapse scene in its own direction file when its setting differs
(a ship at sea, a palace, a ring of walls).
