#!/usr/bin/env python3
"""artkit: plan, process and review LLM-generated pixel-art assets (SPEC section 13).

  python tools/art/artkit.py plan    <episode-id>      write prompts to art/<id>/prompts/
  python tools/art/artkit.py generate <episode-id>     call Gemini for every missing inbox image (--only, --max-images, --force, --dry-run)
  python tools/art/artkit.py status  <episode-id>      which inbox files are present
  python tools/art/artkit.py process <episode-id>      inbox -> out/ (+ manifest.json, review.html)
  python tools/art/artkit.py approve <episode-id> --reviewer NAME
  (use the id `shared` for the role portraits, collapse scenes and icons used by every episode)

The image model is NOT called here. Paste the prompts into Gemini / Midjourney by hand, or add an API
adapter later; either way the files end up in art/<id>/inbox/. Everything after that is deterministic:
crop, downscale, snap to the project palette, clean up, check, and contact-sheet for human review.
"""
from __future__ import annotations

import argparse
import base64
import datetime
import hashlib
import io
import json
import os
import re
import sys
import time
from collections import deque
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "art"
EXTS = (".png", ".jpg", ".jpeg", ".webp")
SCENE = (320, 180)
PORTRAIT = 48
ICON = 16
ASPECT_TOL = 0.12
TALL_FIGURE = 1.4  # height/width above this = probably a full-body pose
LEADER_LOOKS = [
    "tall silver-grey cat with a calm, steady stare and a thin blue clay stripe on the brow",
    "broad ginger cat with a torn ear, warm amber eyes and a bold grin",
    "slim black cat with bright green eyes and one white front paw raised",
    "fluffy cream cat with a round face, gentle eyes and a small leaf tucked behind one ear",
    "brown tabby with a thick ruff of fur, a scar over one eye and a patient look",
    "small quick tortoiseshell cat with sharp eyes and a feather woven into the fur",
]
MIN_BLOB_FRAC = 0.004

ROLES = ["scout", "deputy", "elder", "healer", "warrior", "kit", "envoy"]
ROLE_LOOK = {
    "scout": "lean grey tabby, ears up and alert, a leaf stuck in the fur",
    "deputy": "strong ginger cat with a steady gaze and a blue clay stripe on the shoulder",
    "elder": "old cat with a white muzzle, half-closed wise eyes and thin fur",
    "healer": "brown patched cat carrying a small bundle of green herbs in its mouth",
    "warrior": "black cat with a notched ear and a pale scar across the nose, fur bristling",
    "kit": "small fluffy kitten with oversized pale-blue eyes, slightly scared",
    "envoy": "sleek dark cat with a purple clay mark on the forehead, calm and unreadable",
}
DOG_NOTES = "Make them dogs: upright ears for the scout, floppy ears for the elder and healer, a broad muzzle for the warrior, a puppy for the kit."
COLLAPSE = {
    "food": "An empty prey pile under a grey sky at the edge of a hillside camp; a few cats sit with their backs to it, looking away. Muted, quiet. No cat is shown thin or hurt.",
    "unity": "A cold campfire in the middle of a hillside camp; two groups of cats walk away from it in opposite directions at dusk. Muted, quiet.",
    "strength": "The camp's ring of border stones lies knocked over at dawn; a few cats stand at a distance and look at it. Muted, quiet. No fighting shown. No bones, no skulls, no remains of any animal.",
    "honor": "A round pale moon stone on its ledge in the middle of a camp, dull and dark; cats stand in a wide circle around it, none looking at it. Muted, quiet. No bones, no skulls, no remains of any animal.",
}
ICON_LOOK = {
    "food": "a silver fish",
    "unity": "one single large cat paw print (one pad and four toes), a single shape",
    "strength": "a short stone wall segment with a claw mark across it",
    "honor": "a pale round moon stone with a small glow",
}


# ----------------------------------------------------------------------------- basics
def load_json(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


class Kit:
    def __init__(self):
        self.pal = load_json(ART / "palette.json")
        self.colors = self.pal["colors"]
        self.rgb = [hex2rgb(c["hex"]) for c in self.colors]
        self.by_name = {c["name"]: hex2rgb(c["hex"]) for c in self.colors}
        self.outline = self.by_name[self.pal["outline"]]
        self.checks = load_json(ART / "checks.json")
        flat = []
        for c in self.rgb:
            flat += list(c)
        pad = list(self.outline) * (256 - len(self.rgb))  # pad with an existing colour so output stays on-palette
        self.pal_img = Image.new("P", (1, 1))
        self.pal_img.putpalette(flat + pad)

    def quantize(self, rgb: Image.Image) -> Image.Image:
        return rgb.convert("RGB").quantize(palette=self.pal_img, dither=Image.Dither.NONE).convert("RGB")


def dist(a, b):
    return sum((a[i] - b[i]) ** 2 for i in range(3)) ** 0.5


def mean_quant_error(a: Image.Image, b: Image.Image) -> float:
    pa, pb = list(a.getdata()), list(b.getdata())
    return sum(dist(x, y) for x, y in zip(pa, pb)) / max(1, len(pa))


def despeckle(img: Image.Image, near=64) -> Image.Image:
    """Replace an isolated pixel by its neighbours' majority colour, unless it contrasts strongly
    (stars and sparks are meant to be single pixels)."""
    w, h = img.size
    src, out = img.load(), img.copy()
    po = out.load()
    for y in range(h):
        for x in range(w):
            c = src[x, y]
            nb = [src[x + dx, y + dy] for dy in (-1, 0, 1) for dx in (-1, 0, 1)
                  if (dx or dy) and 0 <= x + dx < w and 0 <= y + dy < h]
            if len(nb) >= 5 and c not in nb:
                m = max(set(nb), key=nb.count)
                if dist(c, m) < near:
                    po[x, y] = m
    return out


def complexity(img: Image.Image, box=None) -> float:
    """Fraction of neighbouring pixel pairs that differ in colour: a cheap 'busyness' measure."""
    im = img.crop(box) if box else img
    w, h = im.size
    px = im.load()
    diff = total = 0
    for y in range(h):
        for x in range(w):
            if x + 1 < w:
                total += 1
                diff += px[x, y] != px[x + 1, y]
            if y + 1 < h:
                total += 1
                diff += px[x, y] != px[x, y + 1]
    return diff / max(1, total)


def luma(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def mean_luma(img: Image.Image, box) -> float:
    px = list(img.crop(box).getdata())
    return sum(luma(p) for p in px) / max(1, len(px))


def pixel_diff(a: Image.Image, b: Image.Image) -> float:
    pa, pb = list(a.getdata()), list(b.getdata())
    return sum(x != y for x, y in zip(pa, pb)) / max(1, len(pa))


def find_inbox(folder: Path, stem: str):
    for e in EXTS:
        p = folder / (stem + e)
        if p.exists():
            return p
    return None


# ----------------------------------------------------------------------------- specs and prompts
def episode_specs(ep, direction):
    specs = [
        {"id": "key-art", "kind": "scene", "title": "Key art (title screen)", "refs": ["key-art.png", "palette-swatch.png"],
         "scene": direction["keyArt"], "rules": "Leave the upper-left sky calm and empty: the title is drawn there.", "check": "title"},
        {"id": "den", "kind": "scene", "title": "Leader's den background", "refs": ["den.png", "palette-swatch.png"],
         "scene": direction["den"], "rules": "The lower third must be calm, EMPTY floor: no animals, no objects, no text box, no panel, no frame and no border anywhere in the image (the game draws its own text card and puts a speaker portrait there). Any cats stay in the upper two thirds.", "check": "bottom"},
    ]
    for e in ep["endings"]:
        if e.get("collapseMeter"):
            continue
        desc = direction.get("endings", {}).get(e["id"])
        if desc is None:
            continue
        specs.append({"id": f"ending-{e['id']}", "kind": "scene", "title": f"Ending: {e['title']}", "refs": ["@key-art", "palette-swatch.png"],
                      "scene": desc, "rules": "Show the same place as this episode's key art (the first attached image), seen from the same distance. Draw nothing that this prompt does not name: no landmarks, terrain or objects copied from the reference images.", "check": None, "ending": e["id"]})
    for c in ep.get("companions") or []:
        look = direction["companions"][c["id"]]
        specs.append({"id": f"portrait-{c['id']}", "kind": "portrait", "title": f"Portrait: {c['name']}", "refs": ["portraits-cats.png", "palette-swatch.png"],
                      "name": c["id"], "look": look, "label": c["name"], "variants": True, "group": "companion"})
    for f in ep.get("factions") or []:
        if not f.get("leader"):
            continue
        look = direction.get("leaders", {}).get(f["id"])
        if look is None:
            continue
        specs.append({"id": f"leader-{f['id']}", "kind": "portrait", "title": f"Leader: {f['leader']['name']} ({f['name']})", "refs": ["portraits-cats.png", "palette-swatch.png"],
                      "name": f["id"], "look": look, "label": f["leader"]["name"], "variants": False, "group": "leader"})
    return specs


def shared_specs():
    specs = []
    for r in ROLES:
        specs.append({"id": f"role-{r}", "kind": "portrait", "title": f"Role portrait: {r} (cat)", "refs": ["portraits-cats.png", "palette-swatch.png"],
                      "name": r, "look": {"species": "cat", "look": ROLE_LOOK[r], "expression": "neutral"}, "label": r.title(), "variants": False, "group": "role"})
    for i, look in enumerate(LEADER_LOOKS, 1):
        specs.append({"id": f"leaderlook-{i}", "kind": "portrait", "title": f"Player leader look {i}", "refs": ["portraits-cats.png", "palette-swatch.png"],
                      "name": str(i), "look": {"species": "cat", "look": look, "expression": "proud, steady"}, "label": f"Leader look {i}", "variants": False, "group": "leaderlook"})
    for m, desc in COLLAPSE.items():
        specs.append({"id": f"collapse-{m}", "kind": "scene", "title": f"Collapse: {m}", "refs": ["key-art.png", "palette-swatch.png"],
                      "scene": desc, "rules": "Any camp, no named landmarks. Keep the lower third calm.", "check": None})
    names = list(ICON_LOOK)
    specs.append({"id": "icons", "kind": "sheet", "title": "Meter icons", "refs": ["palette-swatch.png"], "names": names, "cell": ICON, "variants": False,
                  "labels": names, "looks": [{"species": "icon", "look": ICON_LOOK[n], "expression": ""} for n in names]})
    return specs


def build_prompt(spec, direction, kit):
    style = (ART / "style-block.md").read_text(encoding="utf-8").strip()
    neg = (ART / "negative.md").read_text(encoding="utf-8").strip().replace("\n", " ")
    pal = ", ".join(c["hex"] for c in kit.colors)
    geo = direction.get("geography", "")
    tod = direction.get("timeOfDay", "")
    if spec["kind"] == "scene":
        body = ["Aspect ratio 16:9, wide landscape.", f"Setting: {geo}" if geo else "", f"Time and light: {tod}." if tod else "",
                f"Scene: {spec['scene']}", f"Composition rule: {spec['rules']}"]
        ratio = "16:9"
    elif spec["kind"] == "portrait":
        lk = spec["look"]
        body = ["Square image, ONE character portrait on a flat, pure magenta (#FF00FF) background.",
                f"Subject: a feral {lk['species']}, {lk['look']}. Expression: {lk['expression']}.",
                "Head and shoulders only (chest-up). The head fills about 60 percent of the image height. Three-quarter view facing right, "
                "strong dark outline, one clear distinguishing feature. No body below the chest, no legs, no tail, no floor, no frame, no shadow."]
        ratio = "1:1"
    else:
        icon = spec["cell"] == ICON
        n = len(spec["names"])
        lines = []
        for i, (look, lab) in enumerate(zip(spec["looks"], spec["labels"])):
            who = look["look"] if icon else f"a feral {look['species']}, {look['look']}; expression: {look['expression']}"
            lines.append(f"  {i + 1}. ({lab}) {who}")
        subject = "simple game icons" if icon else "chest-up character portraits"
        body = [f"Square image, {n} {subject} on a flat, pure magenta (#FF00FF) background.",
                "Space the figures evenly in one row or a 2 by 2 grid with wide empty magenta gaps so none touch. "
                "Every figure is complete and fully inside the image. Do not draw a frame, a floor or shadows.",
                "Order, left to right then top to bottom:", *lines,
                "" if icon else "Each portrait: three-quarter view facing right, strong dark outline, one clear distinguishing feature."]
        ratio = "1:1"
    prompt = "\n\n".join([style, "Palette (nearest colour is fine): " + pal] + [b for b in body if b])
    refs = ", ".join("art/{ID}/inbox/key-art.png (this episode's key art)" if r == "@key-art" else f"art/refs/{r}" for r in spec["refs"])
    return ratio, f"""# {spec['title']}

SAVE THE RESULT AS: `art/{{ID}}/inbox/{spec['id']}.png` (jpg or webp also works)
ASPECT: {ratio}
ATTACH THESE FIRST (painting style only; copy none of their objects, landmarks or terrain): {refs}

## PROMPT
{prompt}

## NEGATIVE / AVOID
{neg}
""", sha(prompt.encode()), prompt + "\n\nAvoid: " + neg


BAN_STOP = {"president", "premier", "united", "states", "union", "roman", "senators", "conspirators", "people", "crowds", "crisis", "when", "where", "with", "from", "that"}


def banned_terms(ep):
    terms = set()
    for f in ("pipeline/banned.txt", "pipeline/banned-anywhere.txt", "pipeline/ip-names.txt"):
        p = ROOT / f
        if p.exists():
            terms |= {l.strip().lower() for l in p.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")}
    rev = ep.get("reveal", {})
    if rev.get("mode") == "story":  # tutorial: reveal names are in-world ("Oak Clan (tutorial)"), nothing real to hide
        return terms
    vals = list(rev.get("factionMap", {}).values()) + list(rev.get("companionMap", {}).values()) + [rev.get("realEvent", "")]
    for v in vals:
        terms |= {t.lower() for t in re.findall(r"[A-Za-z]{4,}", v)} - BAN_STOP
    return terms


def check_direction(ep, direction):
    errs = []
    if not direction.get("geography"):
        errs.append("direction.geography is missing")
    comps = {c["id"] for c in ep.get("companions") or []}
    for cid in comps:
        if cid not in direction.get("companions", {}):
            errs.append(f"direction.companions has no entry for '{cid}'")
    for f in ep.get("factions") or []:
        if f.get("leader") and f["id"] not in direction.get("leaders", {}):
            errs.append(f"direction.leaders has no entry for faction '{f['id']}' ({f['leader']['name']})")
    for e in ep["endings"]:
        if not e.get("collapse") and not e.get("collapseMeter") and e["id"] not in direction.get("endings", {}):
            errs.append(f"direction.endings has no entry for non-collapse ending '{e['id']}'")
    text = json.dumps({k: v for k, v in direction.items() if k != "episodeId"}, ensure_ascii=False).lower()
    for t in sorted(banned_terms(ep)):
        if re.search(rf"\b{re.escape(t)}\b", text):
            errs.append(f"banned or real-world term '{t}' in direction.json (the prompt goes to an image model)")
    return errs


def cmd_plan(a):
    kit = Kit()
    folder = ART / a.id
    if a.id == "shared":
        direction, specs = {"geography": "", "timeOfDay": ""}, shared_specs()
    else:
        ep = load_json(next(iter((ROOT / "episodes").glob(f"*/{a.id}.json")), None) or ROOT / "episodes" / "approved" / f"{a.id}.json")
        direction = load_json(folder / "direction.json")
        errs = check_direction(ep, direction)
        if errs:
            print("direction.json is not ready:\n  - " + "\n  - ".join(errs), file=sys.stderr)
            return 1
        specs = episode_specs(ep, direction)
    (folder / "prompts").mkdir(parents=True, exist_ok=True)
    (folder / "inbox").mkdir(parents=True, exist_ok=True)
    plan = {"id": a.id, "generated": datetime.datetime.now().isoformat(timespec="seconds"), "assets": []}
    index = [f"# Paste order for `{a.id}`", "", "Attach the listed reference images first, paste the prompt, save the result into `inbox/`.", ""]
    for n, s in enumerate(specs, 1):
        ratio, md, h, ptxt = build_prompt(s, direction, kit)
        md = md.replace("{ID}", a.id)
        fn = f"{n:02d}-{s['id']}.md"
        (folder / "prompts" / fn).write_text(md, encoding="utf-8")
        plan["assets"].append({**{k: v for k, v in s.items() if k not in ("looks", "look")}, "promptFile": fn, "promptHash": h,
                               "aspect": ratio, "prompt": ptxt})
        index.append(f"{n}. `{s['id']}`: {s['title']} ({ratio}) -> inbox/{s['id']}.png")
    (folder / "plan.json").write_text(json.dumps(plan, indent=2, ensure_ascii=False), encoding="utf-8")
    (folder / "prompts" / "00-index.md").write_text("\n".join(index) + "\n", encoding="utf-8")
    print(f"planned {len(specs)} images for '{a.id}' -> {folder / 'prompts'}")
    return 0


def cmd_status(a):
    plan = load_json(ART / a.id / "plan.json")
    inbox = ART / a.id / "inbox"
    for s in plan["assets"]:
        p = find_inbox(inbox, s["id"])
        print(f"  {'OK     ' if p else 'MISSING'} {s['id']:<28} {p.name if p else ''}")
    return 0


# ----------------------------------------------------------------------------- image processing
def crop_aspect(im, aspect):
    w, h = im.size
    if w / h > aspect:
        nw = int(h * aspect)
        x0 = (w - nw) // 2
        return im.crop((x0, 0, x0 + nw, h))
    nh = int(w / aspect)
    y0 = (h - nh) // 2
    return im.crop((0, y0, w, y0 + nh))


def process_scene(path, kit):
    raw = Image.open(path).convert("RGB")
    aspect_ok = abs((raw.width / raw.height) / (SCENE[0] / SCENE[1]) - 1) < ASPECT_TOL
    small = crop_aspect(raw, SCENE[0] / SCENE[1]).resize(SCENE, Image.BOX)
    q = kit.quantize(small)
    err = mean_quant_error(small, q)
    return despeckle(q), {"quantError": err, "aspectOk": aspect_ok, "source": raw.size}


def detect_key(im):
    w, h = im.size
    pts = [im.crop((x - 2, y - 2, x + 3, y + 3)).resize((1, 1), Image.BOX).getpixel((0, 0)) for x, y in ((2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3))]
    return tuple(sorted(p[i] for p in pts)[len(pts) // 2] for i in range(3))


def key_mask(im, key, tol):
    r, g, b = ImageChops.difference(im, Image.new("RGB", im.size, key)).split()
    m = ImageChops.lighter(ImageChops.lighter(r, g), b)
    return m.point(lambda v: 255 if v > tol else 0).filter(ImageFilter.MedianFilter(3))


def find_blobs(mask, max_w=256, grow=9):
    w, h = mask.size
    sc = min(1.0, max_w / w)
    sw, sh = max(1, int(w * sc)), max(1, int(h * sc))
    small = mask.resize((sw, sh), Image.BOX).point(lambda v: 255 if v > 64 else 0).filter(ImageFilter.MaxFilter(grow))
    px = small.load()
    lab = Image.new("L", (sw, sh), 0)
    lp = lab.load()
    blobs, n = [], 0
    for y in range(sh):
        for x in range(sw):
            if px[x, y] and not lp[x, y]:
                n += 1
                if n > 250:
                    break
                dq, lp[x, y] = deque([(x, y)]), n
                x0 = x1 = x
                y0 = y1 = y
                area = 0
                while dq:
                    cx, cy = dq.popleft()
                    area += 1
                    x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < sw and 0 <= ny < sh and px[nx, ny] and not lp[nx, ny]:
                            lp[nx, ny] = n
                            dq.append((nx, ny))
                if area >= MIN_BLOB_FRAC * sw * sh:
                    blobs.append({"label": n, "area": area, "cx": (x0 + x1) / 2, "cy": (y0 + y1) / 2, "h": y1 - y0 + 1})
    blobs_sorted = sorted(blobs, key=lambda b: b["cy"])
    rows, cur = [], []
    med_h = sorted(b["h"] for b in blobs)[len(blobs) // 2] if blobs else 1
    for b in blobs_sorted:
        if cur and b["cy"] - (sum(c["cy"] for c in cur) / len(cur)) > 0.6 * med_h:
            rows.append(cur)
            cur = []
        cur.append(b)
    if cur:
        rows.append(cur)
    ordered = [b for r in rows for b in sorted(r, key=lambda b: b["cx"])]
    lab_hi = lab.resize((w, h), Image.NEAREST)
    return ordered, lab_hi


def build_cell(raw, blob_mask, size, kit):
    box = blob_mask.getbbox()
    if not box:
        return None
    rgba = raw.crop(box).convert("RGBA")
    rgba.putalpha(blob_mask.crop(box))
    inner = size - 2
    s = min(inner / rgba.width, inner / rgba.height)
    nw, nh = max(1, round(rgba.width * s)), max(1, round(rgba.height * s))
    fig = rgba.convert("RGBa").resize((nw, nh), Image.BOX).convert("RGBA")
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(fig, ((size - nw) // 2, size - 1 - nh))
    alpha = out.getchannel("A").point(lambda v: 255 if v >= 128 else 0)
    rgb = kit.quantize(out.convert("RGB"))
    cell = rgb.convert("RGBA")
    cell.putalpha(alpha)
    return add_outline(cell, kit.outline)


def add_outline(img, col):
    w, h = img.size
    src, out = img.load(), img.copy()
    po = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 0:
                        po[x, y] = (*col, 255)
                        break
    return out


def process_sheet(path, spec, kit):
    raw = Image.open(path).convert("RGB")
    key = detect_key(raw)
    mask = key_mask(raw, key, kit.checks["keyTolerance"])
    blobs, lab = find_blobs(mask)
    want = len(spec["names"])
    info = {"keyColour": "#%02X%02X%02X" % key, "found": len(blobs), "expected": want}
    if len(blobs) != want:
        return None, info
    cells = []
    info["tall"] = []
    for b in blobs:
        bm = lab.point(lambda v, L=b["label"]: 255 if v == L else 0)
        m = ImageChops.darker(bm, mask)
        box = m.getbbox()
        if spec["cell"] == PORTRAIT and box and (box[3] - box[1]) / max(1, box[2] - box[0]) > TALL_FIGURE:
            # full-body pose: keep head and shoulders (top 65% of the figure)
            m = m.copy()
            m.paste(0, (0, box[1] + int(0.65 * (box[3] - box[1])), m.width, m.height))
            info["tall"].append(True)
        cells.append(build_cell(raw, m, spec["cell"], kit))
    return cells, info


def badge(img, kind, kit):
    d = ImageDraw.Draw(img)
    s = img.width
    x0, y0 = s - 8, s - 8
    c = kit.by_name
    if kind == "fallen":
        d.ellipse([x0, y0, x0 + 6, y0 + 6], fill=(*c["moon"], 255), outline=(*c["outline"], 255))
        d.point((x0 + 2, y0 + 2), fill=(*c["moon_dim"], 255))
    else:
        d.rectangle([x0, y0, x0 + 6, y0 + 6], fill=(*c["rival"], 255), outline=(*c["outline"], 255))
        d.line([x0 + 3, y0 + 1, x0 + 3, y0 + 3], fill=(*c["white"], 255))
        d.point((x0 + 3, y0 + 5), fill=(*c["white"], 255))


def variant(cell, kind, kit):
    w, h = cell.size
    src = cell.load()
    out = cell.copy()
    po = out.load()
    rival = kit.by_name["rival_light"]
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if not a:
                continue
            if kind == "fallen":
                gr = luma((r, g, b))
                po[x, y] = (int((r * 0.4 + gr * 0.6) * 0.6), int((g * 0.4 + gr * 0.6) * 0.6), int((b * 0.4 + gr * 0.6) * 0.6), 255)
            else:
                edge = any(not (0 <= x + dx < w and 0 <= y + dy < h) or src[x + dx, y + dy][3] == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                if edge and (r, g, b) == kit.outline:
                    po[x, y] = (*rival, 255)
    alpha = out.getchannel("A")
    q = kit.quantize(out.convert("RGB")).convert("RGBA")
    q.putalpha(alpha)
    badge(q, kind, kit)
    return q


def cell_metrics(cell, kit):
    px = list(cell.getdata())
    opaque = [p for p in px if p[3]]
    w = cell.width
    fill = len(opaque) / len(px)
    cx = sum(i % w for i, p in enumerate(px) if p[3]) / max(1, len(opaque)) / w
    inner = [p[:3] for p in opaque if p[:3] != kit.outline]
    mean = tuple(sum(p[i] for p in inner) / max(1, len(inner)) for i in range(3))
    return {"fill": fill, "cx": cx, "colours": len({p[:3] for p in opaque}), "mean": mean}


def alpha_diff(a, b):
    pa, pb = list(a.getdata()), list(b.getdata())
    union = diff = 0
    for x, y in zip(pa, pb):
        if x[3] or y[3]:
            union += 1
            if x != y:
                diff += 1
    return diff / max(1, union)


# ----------------------------------------------------------------------------- process + review
def level(ok, warn=False):
    return "ok" if ok else ("warn" if warn else "fail")


def cmd_process(a):
    kit = Kit()
    folder = ART / a.id
    plan = load_json(folder / "plan.json")
    inbox, out = folder / "inbox", folder / "out"
    out.mkdir(parents=True, exist_ok=True)
    ck = kit.checks
    checks, scenes, assets, inputs = [], {}, {"endings": {}, "portraits": {}}, {}
    cards = []  # for the review sheet
    missing = []
    people = []  # every processed portrait, for the "look different from each other" check

    def add(aid, lvl, msg):
        checks.append({"asset": aid, "level": lvl, "msg": msg})

    for s in plan["assets"]:
        p = find_inbox(inbox, s["id"])
        if not p:
            missing.append(s["id"])
            continue
        inputs[p.name] = sha(p.read_bytes())
        if s["kind"] == "portrait":
            s = {**s, "kind": "sheet", "names": [s["name"]], "cell": PORTRAIT}
        if s["kind"] == "scene":
            img, m = process_scene(p, kit)
            fn = f"{s['id']}.png"
            img.save(out / fn)
            scenes[s["id"]] = img
            if s["id"] == "key-art":
                assets["keyArt"] = fn
            elif s["id"] == "den":
                assets["den"] = fn
            elif s.get("ending"):
                assets["endings"][s["ending"]] = fn
            else:
                assets.setdefault("collapse", {})[s["id"].replace("collapse-", "")] = fn
            e = m["quantError"]
            add(s["id"], "fail" if e > ck["quantError"]["fail"] else "warn" if e > ck["quantError"]["warn"] else "ok",
                f"style drift {e:.1f} (mean distance of the raw image from the palette; warn > {ck['quantError']['warn']}, fail > {ck['quantError']['fail']})")
            if not m["aspectOk"]:
                add(s["id"], "fail", f"source {m['source'][0]}x{m['source'][1]} is not 16:9 (tolerance {ASPECT_TOL:.0%}); a centre crop would cut the composition. Regenerate this image.")
            if s.get("check") == "title":
                z = (0, 0, int(SCENE[0] * 0.4), int(SCENE[1] * 0.3))
                lm, cx = mean_luma(img, z), complexity(img, z)
                add(s["id"], level(lm <= ck["titleZone"]["maxLuma"] and cx <= ck["titleZone"]["maxComplexity"], True),
                    f"title zone (upper-left): brightness {lm:.0f}, busyness {cx:.2f}")
            if s.get("check") == "bottom":
                r = complexity(img, (0, int(SCENE[1] * 0.65), SCENE[0], SCENE[1])) / max(1e-6, complexity(img))
                add(s["id"], level(r <= ck["bottomCalm"]["maxRatio"], True), f"lower third busyness is {r:.2f}x the image average (must be <= {ck['bottomCalm']['maxRatio']})")
            cards.append({"id": s["id"], "title": s["title"], "img": img, "scale": 3})
        else:
            cells, info = process_sheet(p, s, kit)
            if cells is None:
                add(s["id"], "fail", f"found {info['found']} figures on the sheet, expected {info['expected']} (key colour {info['keyColour']}). Regenerate with wider gaps, or fewer figures.")
                continue
            metrics = []
            for name, cell in zip(s["names"], cells):
                m = cell_metrics(cell, kit)
                metrics.append(m)
                bad = []
                if not ck["portraitFill"]["min"] <= m["fill"] <= ck["portraitFill"]["max"]:
                    bad.append(f"fills {m['fill']:.0%} of the frame")
                if not ck["portraitCentroidX"]["min"] <= m["cx"] <= ck["portraitCentroidX"]["max"]:
                    bad.append("off-centre")
                if m["colours"] < ck["portraitMinColours"]:
                    bad.append(f"only {m['colours']} colours")
                if info.get("tall"):
                    bad.append("model drew a full-body pose; cropped to head and shoulders, check the result")
                add(f"{s['id']}:{name}", "warn" if bad else "ok", ("; ".join(bad)) or "framing ok")
                base = s["id"] if s.get("group") else f"{s['id']}-{name}"
                cell.save(out / f"{base}.png")
                if s.get("variants"):
                    variant(cell, "fallen", kit).save(out / f"{base}.fallen.png")
                    variant(cell, "turned", kit).save(out / f"{base}.turned.png")
                    assets["portraits"][name] = {"alive": f"{base}.png", "fallen": f"{base}.fallen.png", "turned": f"{base}.turned.png"}
                elif s.get("group"):
                    key = {"leader": "leaders", "role": "roles", "leaderlook": "leaderLooks"}[s["group"]]
                    assets.setdefault(key, {})[name] = f"{base}.png"
                else:
                    assets.setdefault(s["id"], {})[name] = f"{base}.png"
                cards.append({"id": f"{s['id']}:{name}", "title": name, "img": cell, "scale": 8 if s["cell"] == PORTRAIT else 12})
            if s["cell"] == PORTRAIT:
                for name, cell, m in zip(s["names"], cells, metrics):
                    people.append((s["id"], cell, m))
    for i in range(len(people)):
        for j in range(i + 1, len(people)):
            pd = alpha_diff(people[i][1], people[j][1])
            cd = dist(people[i][2]["mean"], people[j][2]["mean"])
            if pd < ck["portraitDistinct"]["minPixelDiff"] and cd < ck["portraitDistinct"]["minColourDist"]:
                add(f"{people[i][0]}~{people[j][0]}", "warn", f"look too alike: shape diff {pd:.0%}, colour distance {cd:.0f}")
    ids = list(scenes)
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            d = pixel_diff(scenes[ids[i]], scenes[ids[j]])
            if d < ck["sceneDistinct"]["minPixelDiff"]:
                add(f"{ids[i]}~{ids[j]}", "warn", f"scenes are near-duplicates ({d:.0%} of pixels differ)")
    for m in missing:
        add(m, "warn", "no file in inbox/ yet")
    manifest = {"episodeId": a.id, "palette": kit.pal["version"], "source": "manual", "generated": datetime.datetime.now().isoformat(timespec="seconds"),
                "complete": not missing, "assets": assets, "inputs": inputs, "prompts": {s["id"]: s["promptHash"] for s in plan["assets"]},
                "checks": checks, "review": {"status": "draft"}}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    write_review(out / "review.html", a.id, cards, checks, missing)
    n = {k: sum(c["level"] == k for c in checks) for k in ("ok", "warn", "fail")}
    print(f"processed {len(cards)} images for '{a.id}': {n['ok']} ok, {n['warn']} warn, {n['fail']} fail; {len(missing)} missing")
    print(f"review sheet: {out / 'review.html'}")
    return 1 if n["fail"] else 0


def data_uri(img):
    b = io.BytesIO()
    img.save(b, "PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()


def write_review(path, eid, cards, checks, missing):
    by = {}
    for c in checks:
        by.setdefault(c["asset"].split(":")[0].split("~")[0], []).append(c)
    h = [f"<!doctype html><meta charset=utf-8><title>Art review: {eid}</title><style>body{{background:#121219;color:#e8e3c8;font:14px system-ui;margin:24px}}"
         ".card{display:inline-block;vertical-align:top;margin:0 18px 22px 0;max-width:980px}img{image-rendering:pixelated;background:#1a1e2c;display:block}"
         ".ok{color:#7fd17f}.warn{color:#f2a541}.fail{color:#ff6b6b}li{margin:2px 0}</style>",
         f"<h1>Art review: {eid}</h1><p>Look for: text or letters in the image, wrong geography (are the boulders above the right camp?), gore, "
         "real-world imagery, two characters that look alike. Fix by regenerating that one image. Then run "
         f"<code>artkit.py approve {eid} --reviewer NAME</code>.</p>"]
    for c in cards:
        k = c["id"].split(":")[0]
        h.append(f"<div class=card><h3>{c['title']}</h3><img src='{data_uri(c['img'])}' width={c['img'].width * c['scale']}><ul>")
        for x in by.get(k, []):
            if x["asset"] == c["id"] or ":" not in x["asset"]:
                h.append(f"<li class={x['level']}>{x['level'].upper()}: {x['msg']}</li>")
        h.append("</ul></div>")
    other = [c for c in checks if "~" in c["asset"] or c["asset"] in missing]
    if other:
        h.append("<h2>Cross-checks and missing files</h2><ul>" + "".join(f"<li class={c['level']}>{c['level'].upper()} {c['asset']}: {c['msg']}</li>" for c in other) + "</ul>")
    path.write_text("".join(h), encoding="utf-8")


def cmd_approve(a):
    mp = ART / a.id / "out" / "manifest.json"
    m = load_json(mp)
    fails = [c for c in m["checks"] if c["level"] == "fail"]
    if fails or not m["complete"]:
        print("cannot approve: " + ("failing checks" if fails else "images still missing"), file=sys.stderr)
        return 1
    m["review"] = {"status": "approved", "reviewer": a.reviewer, "date": datetime.date.today().isoformat()}
    mp.write_text(json.dumps(m, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"approved '{a.id}' by {a.reviewer}")
    return 0


# ----------------------------------------------------------------------------- generate (image model)
MODELS = ["gemini-nano-banana-2.1", "gemini-2.5-flash-image"]
MAX_TRIES = 3


class GeminiBackend:
    """Gemini Nano Banana via google-genai. Needs GEMINI_API_KEY in the repo-root .env (never printed or logged)."""

    def __init__(self):
        from dotenv import load_dotenv
        from google import genai

        load_dotenv(ROOT / ".env")
        key = os.environ.get("GEMINI_API_KEY")
        if not key:
            sys.exit("GEMINI_API_KEY missing. Put it in the repo-root .env file.")
        self.client = genai.Client(api_key=key)
        self.models = [os.environ["CLANFALL_IMAGE_MODEL"]] if os.environ.get("CLANFALL_IMAGE_MODEL") else list(MODELS)
        self.used = None

    def generate(self, prompt, refs, aspect):
        from google.genai import types

        contents = [prompt] + [Image.open(r) for r in refs if Path(r).exists()]
        errors = []
        for model in self.models:
            try:
                try:
                    cfg = types.GenerateContentConfig(response_modalities=["IMAGE"], image_config=types.ImageConfig(aspect_ratio=aspect))
                except (TypeError, AttributeError):
                    cfg = types.GenerateContentConfig(response_modalities=["TEXT", "IMAGE"])
                    contents[0] = f"{prompt}\n\nOutput aspect ratio {aspect}."
                resp = self.client.models.generate_content(model=model, contents=contents, config=cfg)
                for cand in resp.candidates or []:
                    for part in (cand.content.parts if cand.content and cand.content.parts else []):
                        inline = getattr(part, "inline_data", None)
                        if inline and inline.data:
                            raw = inline.data
                            self.used = model
                            return base64.b64decode(raw) if isinstance(raw, str) else raw
                errors.append(f"{model}: no image in response")
            except Exception as e:  # noqa: BLE001 - report every failure, try the next model
                errors.append(f"{model}: {type(e).__name__}: {str(e)[:160]}")
        raise RuntimeError("; ".join(errors))


class FakeBackend:
    """Offline stand-in for tests ONLY (`generate --backend fake`): crops figures out of art/refs, never calls a model."""

    used = "fake"

    def __init__(self):
        self.calls = 0

    def generate(self, prompt, refs, aspect):
        self.calls += 1
        k = Image.open(ART / "refs" / "key-art.png").convert("RGB")
        if aspect == "16:9":
            w, h = k.size
            if os.environ.get("CLANFALL_FAKE_BAD_ASPECT") and self.calls == 1:
                k = k.crop((0, 0, int(h * 4 / 3), h))  # first answer comes back 4:3, like the real model did
            im = k.resize((1280, int(1280 * k.height / k.width)))
        else:
            sheet = Image.open(ART / "refs" / "portraits-cats.png").convert("RGB")
            n = 7
            cw = sheet.width // n
            i = (self.calls - 1) % n
            cell = sheet.crop((i * cw, 0, (i + 1) * cw, sheet.height))
            im = Image.new("RGB", (1024, 1024), (255, 0, 255))
            cell = cell.resize((800, int(800 * cell.height / cell.width)))
            im.paste(cell, (112, 112))
        b = io.BytesIO()
        im.save(b, "PNG")
        return b.getvalue()


def aspect_ok(raw_bytes, aspect):
    w, h = Image.open(io.BytesIO(raw_bytes)).size
    tw, th = (16, 9) if aspect == "16:9" else (1, 1)
    return abs((w / h) / (tw / th) - 1) < ASPECT_TOL


def cmd_generate(a):
    plan = load_json(ART / a.id / "plan.json")
    inbox = ART / a.id / "inbox"
    inbox.mkdir(parents=True, exist_ok=True)
    only = set(a.only or [])
    todo = [s for s in plan["assets"] if (not only or s["id"] in only) and (a.force or not find_inbox(inbox, s["id"]))]
    unknown = only - {s["id"] for s in plan["assets"]}
    if unknown:
        print("unknown asset ids: " + ", ".join(sorted(unknown)), file=sys.stderr)
        return 1
    if a.max_images is not None:
        todo = todo[: a.max_images]
    print(f"'{a.id}': {len(todo)} image(s) to generate" + (" (dry run)" if a.dry_run else ""))
    if a.dry_run or not todo:
        for s in todo:
            print(f"  would generate {s['id']} ({s['aspect']})")
        return 0
    backend = FakeBackend() if a.backend == "fake" else GeminiBackend()
    log = []
    failed = 0
    stop = False
    for s in todo:
        if stop:
            break
        refs = [str(ART / a.id / "inbox" / "key-art.png") if r == "@key-art" else str(ART / "refs" / r) for r in s["refs"]]
        tries, ok_bytes, last_err, got = 0, None, None, None
        while tries < MAX_TRIES:
            tries += 1
            t0 = time.time()
            try:
                got = backend.generate(s["prompt"], refs, s["aspect"])
            except Exception as e:  # noqa: BLE001
                last_err = str(e)
                print(f"  {s['id']}: try {tries} failed: {last_err[:200]}")
                if "RESOURCE_EXHAUSTED" in last_err or "429" in last_err[:120]:
                    stop = True  # quota or spending cap: retrying only burns time, stop the whole run
                    break
                continue
            if aspect_ok(got, s["aspect"]):
                ok_bytes = got
                break
            print(f"  {s['id']}: try {tries} came back with the wrong aspect ratio, retrying")
        status = "ok"
        if ok_bytes is None and got is not None:
            ok_bytes, status = got, "wrong-aspect"  # keep it so the reviewer can see; process will FAIL it
        if ok_bytes is None:
            status = "error"
            failed += 1
        else:
            Image.open(io.BytesIO(ok_bytes)).convert("RGB").save(inbox / f"{s['id']}.png")
        print(f"  {s['id']}: {status} after {tries} try(s)")
        log.append({"asset": s["id"], "status": status, "tries": tries, "model": getattr(backend, "used", None), "promptHash": s["promptHash"],
                    "ms": int((time.time() - t0) * 1000), "error": last_err if status == "error" else None})
    (ART / a.id / "generate-log.json").write_text(json.dumps({"time": datetime.datetime.now().isoformat(timespec="seconds"), "runs": log}, indent=2), encoding="utf-8")
    print(f"done: {sum(l['status'] == 'ok' for l in log)} ok, {sum(l['status'] == 'wrong-aspect' for l in log)} wrong aspect, {failed} error")
    if stop:
        print("STOPPED EARLY: the API reported a quota / spending-cap limit. Raise the limit, then re-run the same command: it only generates what is still missing.")
    return 1 if failed else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for n, fn in (("plan", cmd_plan), ("generate", cmd_generate), ("status", cmd_status), ("process", cmd_process), ("approve", cmd_approve)):
        p = sub.add_parser(n)
        p.add_argument("id")
        if n == "generate":
            p.add_argument("--only", nargs="*", help="asset ids to (re)generate")
            p.add_argument("--max-images", type=int, default=None)
            p.add_argument("--force", action="store_true", help="regenerate even if the inbox already has the file")
            p.add_argument("--dry-run", action="store_true")
            p.add_argument("--backend", choices=["gemini", "fake"], default="gemini")
        if n == "approve":
            p.add_argument("--reviewer", required=True)
        p.set_defaults(fn=fn)
    a = ap.parse_args()
    sys.exit(a.fn(a))


if __name__ == "__main__":
    main()
