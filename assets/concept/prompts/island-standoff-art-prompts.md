# The Boulder Standoff — art prompts

Each asset below has a prompt for Gemini or Midjourney and a matching draft in `assets/concept/island-standoff/` (regenerate with `python tools/art/render_concepts.py`, needs Pillow).
The drafts were drawn from these prompts in code, as low-resolution pixel art scaled up by whole numbers.
Treat them as layout and palette references. Feed a draft to the image model as an image reference along
with its prompt, so the model keeps the composition and only improves the rendering.

## 0. Style block (prepend to every prompt)

> Coarse blocky pixel art in the style of a voxel sandbox game seen in 2D: hard square pixels, no
> anti-aliasing, no gradients except stepped dithering, limited palette of about 24 colours, chunky shapes
> readable at thumbnail size. Calm, warm and slightly melancholic tone, a storybook for children aged 8–14.
> Feral cats (or dogs) living in the wild as a clan. Natural animal bodies on four legs, no clothing, no
> human objects except simple clan markers (stones, banners of woven grass, bones). No text, no letters, no
> logos, no watermark.

**Palette anchors:** night navy `#141C33`, deep sea `#1F3B5C`, moonlight `#E8E3C8`, firelight `#F2A541`,
ember `#C4502B`, moss `#4E7A3A`, stone `#6B6E78`, dark stone `#3A3C45`, pelt ginger `#D08A3E`,
pelt grey `#8C8C94`, pelt black `#2A2A30`, Far-Marsh accent (rival) `#7A5BA6`, Hilltop accent (player) `#3E8FB0`.

**Negative prompt / avoid:** smooth vector, 3D render, photorealism, anime eyes, humanoid animals, clothing,
weapons, blood, gore, guns, missiles, flags of real countries, text, UI chrome, blurry upscale.

**Midjourney suffix:** `--ar 16:9 --style raw --stylize 100 --no text, letters, blood, weapons, 3d render`
(use `--ar 1:1` for portraits and icons). For Gemini, add "Output at 1280×720" or "square 1024×1024".

---

## A1. Key art / title screen (16:9) → `a1-key-art.png`

Geography (keep it exactly; the story depends on it): **two camps face each other across a river, and each
camp lies at the foot of the other clan's ridge.** Boulders sit on the top edge of each ridge, directly
above the opposite camp. Nothing is on an island and nothing crosses water.

> [Style block] A moonlit river valley at night, seen straight on. The valley is closed in the distance by
> low dark hills; a full moon sits high in the middle and shows as a broken stepped stripe on the river.
> On the LEFT, a tall block-built rocky ridge. At its foot, a warm orange campfire glows from a cave mouth
> and two cats rest on the grassy bank. At the very top of this ridge, a pyramid of huge round boulders is
> stacked on the edge, directly above that camp, with one grey cat watching beside it. On the RIGHT, a
> slightly lower ridge, mirrored. At its foot a violet campfire glows from a cave mouth and two pale cats
> rest on the bank; on its top a smaller boulder pyramid sits above that camp, with one ginger cat
> watching. Tension and stillness. Leave the upper-left sky empty for a title.

## A2. Leader's Den background (16:9) → `a2-den-bg.png`

> [Style block] Interior of a cave den built from big square stone blocks, seen straight on, like a stage.
> A small campfire in the centre-left casts warm orange light on the walls. On the back wall, a woven grass
> banner with a simple blue paw emblem. A round pale "Moon Stone" on a low rock ledge on the right. The cave
> mouth at the back shows a sliver of night sky, a river, and a far ridge with a small pile of boulders. The lower third of the image is floor and must be
> calm and uncluttered, because a speaker portrait stands there and a text card covers the bottom edge.

## A3. Speaker portraits, cats (1:1 each, sheet of 7) → `a3-speakers-cats.png`

Shared: > [Style block] Single feral cat, three-quarter view facing right, sitting, from chest up, plain dark
> background, strong silhouette, one clear distinguishing feature.

| Role | Add to prompt |
|---|---|
| Scout | lean grey tabby, ears up and alert, wet paws, a leaf stuck to its fur |
| Deputy | strong ginger cat, steady gaze, a blue Hilltop clan mark (stripe of blue clay) on the shoulder |
| Elder | old cat with a white muzzle, half-closed wise eyes, thinner fur |
| Healer | brown cat with a small bundle of herbs held in its mouth |
| Warrior | black cat with a notched ear and a pale scar across the nose, fur bristling |
| Kit | small fluffy kitten with oversized eyes, slightly scared |
| Envoy (Far-Marsh) | sleek dark cat with a purple Far-Marsh clay mark on the forehead, calm and unreadable |

## A4. Speaker portraits, dogs (same roles, sheet of 7) → `a4-speakers-dogs.png`

Same as A3 with "feral dog" instead of "feral cat"; ears and muzzle shapes clearly canine (floppy ears for
the elder, upright ears for the scout, broad muzzle for the warrior, puppy for the kit).

## A5. Meter icons (1:1, 4 icons on one sheet) → `a5-meter-icons.png`

> [Style block] Four tiny icons on a dark background, each readable at 16×16 pixels:
> (1) Prey/Food: a silver fish; (2) Unity: three paw prints in a circle; (3) Borders/Strength: a stone wall
> segment with a claw mark; (4) Code/Honor: a pale round moon stone with a small glow.

## A6. Ending vignettes (16:9 each, 4 images) → `a6-ending-*.png`

| File | Prompt (after the style block) |
|---|---|
| `a6-ending-landslide.png` | Solemn, not violent. Dawn after a disaster: the left ridge is broken, boulders lie scattered at its foot and the cave camp is buried under rocks. On the bank beside the rubble a ring of cats sits around a small memorial cairn under a pale moon. The right ridge and its camp are untouched. Muted blue-grey palette, a single warm ember. |
| `a6-ending-quiet-peace.png` | Early morning. Both ridge tops are bare; the boulders are gone. One cat on the left bank looks across the river, calm. Soft gold sunrise, sea calm. |
| `a6-ending-open-peace.png` | Night, full moon. Both ridge tops are bare. Two groups of cats, one with blue marks and one with purple, sit on opposite banks; the cleared boulders are lined up at each bank's edge. Hopeful. |
| `a6-ending-cold-standoff.png` | Overcast dusk. Both boulder stacks still sit on their ridges. Two lone cats, one on each bank, stare at each other across grey water. Very still, cold palette. |

## A7. Gameplay screen mockup (16:9) → `a7-ui-mockup.png`

This one is a layout reference for the developer, not for an image model. If you regenerate it, generate the
den background (A2) and portrait (A3) separately and lay out the UI in code. Layout: den background full-bleed;
four meter bars across the top (icon + label + bar); speaker portrait standing lower-left on the den floor;
bottom card panel with speaker name, the dilemma text in a clean readable font, and 3 large numbered choice
buttons; a turn counter "Turn 1 / 10" top right.

## A8. Episode tile (3:2) → `a8-episode-tile.png`

The whole of A1 (16:9) with a stone-block frame border, used in the episode picker.
