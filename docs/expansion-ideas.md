# Expansion ideas

Origin: alpha feedback from the kids (Dec 2026). The older one wants to customize the game and loves pixel art. The goal is
a longer-term path toward a Minecraft-ish world where kids make things, without giving up the project's constraints:

- Runtime stays browser-only and makes no network requests; nothing is collected or sent anywhere.
- The engine is deterministic and every episode is zod-validated and simulated before it ships.
- Kid-safe content: no gore, no brand names, nothing a kid can draw or write that the game cannot display safely.
- API keys live only on the operator's machine (never in the shipped game).
- Anything a kid makes is part of their profile and travels in the profile backup file.

## 1. Pixel-art studio — IMPLEMENTED

Open "Art studio" in the top bar.

- A picture is a **resource** the profile owns: 32×32 pixels, a fixed 15-colour palette plus transparent, a name (≤20 chars),
  at most 24 pictures per profile. Tools: pencil, bucket fill, eraser, mirror (draws both sides, good for faces), undo, clear.
- **Assign** a saved picture to a character: "You" (in one story or every story), a companion, or a rival leader in a
  specific story. The game then shows the picture instead of the generated art wherever that character appears (roster,
  profile popup, attack and fall screens, briefing cast).
- **Unassign** ("Stop using") removes only the link; the picture stays in the studio.
- **Delete** needs an explicit confirmation dialog and also removes any assignments of that picture.
- Stored under `clanfall:v2:p:<NAME>:art` as `{pictures:[{id,name,rows[32],created}], assign:{"<story>:<character>": id}}`.
  Rows are strings of palette indices (`0-9a-e`, `.` = transparent), about 1 KB per picture.
- Included in the backup file (key `art`). Restoring merges: pictures are added, the live profile's assignments win.
- Code: `game/pixel-art.ts` (pure, tested), `game/studio.ts` (editor UI), override hook `setArtOverride` in `game/art.ts`.

Ideas for later: import/export a single picture as a PNG; animated 2-frame sprites; assigning to endings or scenes;
sharing a picture between siblings as a file.

## 2. Episode builder as a form (next)

A guided editor that writes the existing episode JSON: pick a historical crisis, add 8–12 cards, set each choice's effects
with sliders. The existing validator and simulator run live ("this episode is unwinnable", "random play beats it") so the
quality gate becomes the lesson. Kid-made episodes would live in the profile (and the backup), clearly marked as "made by
NAME", and never enter the approved wave list or the badge totals.

## 3. LLM helper, operator side only

The API key cannot live in a static browser game. A local script (like `tools/art/artkit.py`) on the parent's PC takes a
kid's one-line idea ("a story about the Great Fire of London"), drafts an episode and art direction through the existing
pipeline, and the parent reviews it. The result is delivered as a file the kid imports into their profile. The kid directs,
the parent approves.

## 4. Minecraft-ish world (much later)

A shared tile map where each episode is a place to visit. Finished episodes change the map; kid-made episodes and
pictures appear as new places. Deferred: it is a different game and needs persistent world state. It only pays off once
items 1 and 2 give kids enough of their own content to place there.

## Waves

Episodes ship in waves (`episodes/waves.json`). Badges are earned per wave and kept forever; shipping a new wave never
removes earlier badges. See `game/achievements.ts`.
