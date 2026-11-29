"""Draft pixel-art renderer for the Island Standoff concept assets.
Everything is drawn at low native resolution with hard pixels, then scaled by whole numbers."""
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

import os
OUT = os.environ.get("CLANFALL_OUT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "concept", "island-standoff")
os.makedirs(OUT, exist_ok=True)

def hx(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

P = {k: hx(v) for k, v in dict(
    night="#141C33", night_top="#0B1022", night_low="#24345E", sea="#1F3B5C", sea_dark="#162B45",
    sea_light="#2E5A80", moon="#E8E3C8", moon_dim="#B9B59E", fire="#F2A541", fire_hot="#FFE08A",
    ember="#C4502B", moss="#4E7A3A", moss_dark="#35562A", moss_light="#6B9A4A", dirt="#5C4630",
    stone="#6B6E78", stone_dark="#3A3C45", stone_light="#8A8D96", stone_deep="#2A2B32",
    ginger="#D08A3E", ginger_dark="#9C5F24", grey="#8C8C94", grey_dark="#5E5E66", black="#2A2A30",
    black_light="#45454E", brown="#7B5A3C", brown_dark="#553D27", cream="#EADBC0", white="#F2EFE6",
    pink="#D98C8C", rival="#7A5BA6", rival_light="#9E82C8", player="#3E8FB0", player_light="#68B4D4",
    outline="#121219", herb="#5FA04A", herb_dark="#3D6E2E", bg="#1A1E2C", bg2="#232838",
    dawn_top="#2B3A5C", dawn_low="#C98A6B", gold_top="#3C5A8A", gold_low="#F0C27A",
    grey_top="#3E4452", grey_low="#7C8290", grey_sea="#4A5563",
).items()}

def up(img, k):
    return img.resize((img.width * k, img.height * k), Image.NEAREST)

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(4))

def stepped_sky(d, w, y0, y1, top, low, steps=7):
    """Sky in flat bands with a checker dither row between bands."""
    band = (y1 - y0) / steps
    for i in range(steps):
        c = lerp(top, low, i / (steps - 1))
        ya, yb = int(y0 + i * band), int(y0 + (i + 1) * band)
        d.rectangle([0, ya, w, yb], fill=c)
        if i < steps - 1:
            c2 = lerp(top, low, (i + 1) / (steps - 1))
            for x in range(0, w, 2):
                d.point((x + (yb % 2), yb - 1), fill=c2)

def block_terrain(img, heights, bs, base_y, rnd, grass=True, top_col=None, stone=None):
    """heights: list of block counts per column (from base_y upward). Minecraft-like blocks."""
    d = ImageDraw.Draw(img)
    stone = stone or [P["stone"], P["stone_dark"], P["stone_light"]]
    for ci, hcount in enumerate(heights):
        x = ci * bs
        for r in range(hcount):
            y = base_y - (r + 1) * bs
            top = r == hcount - 1
            if top and grass:
                d.rectangle([x, y, x + bs - 1, y + bs - 1], fill=P["dirt"])
                d.rectangle([x, y, x + bs - 1, y + 1], fill=top_col or P["moss"])
                for px in range(x, x + bs, 2):
                    if rnd.random() < 0.5:
                        d.point((px, y + 2), fill=top_col or P["moss"])
            else:
                c = stone[0] if rnd.random() < 0.6 else stone[1]
                d.rectangle([x, y, x + bs - 1, y + bs - 1], fill=c)
                d.line([x, y + bs - 1, x + bs - 1, y + bs - 1], fill=P["stone_deep"])
                d.line([x + bs - 1, y, x + bs - 1, y + bs - 1], fill=P["stone_deep"])
                if rnd.random() < 0.35:
                    d.point((x + rnd.randint(1, bs - 3), y + rnd.randint(1, bs - 3)), fill=stone[2])

def shade(img, factor):
    """Darken (factor<1) an RGBA image keeping alpha, quantised."""
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            px[x, y] = (int(r * factor), int(g * factor), int(b * factor), a)
    return img

# ---------- tiny sitting-cat silhouette (7x8), facing right ----------
CAT_SIT = [
    "..x.x..",
    "..xxx..",
    "..xxxx.",
    "..xxx..",
    ".xxxx..",
    "xxxxx..",
    "xxxxx.x",
    "xxxxxxx",
]

def stamp(d, sprite, x, y, col, flip=False, mark=None):
    for j, row in enumerate(sprite):
        for i, ch in enumerate(row[::-1] if flip else row):
            if ch == "x":
                d.point((x + i, y + j), fill=col)
    if mark:
        d.point((x + (4 if flip else 2), y + 5), fill=mark)

def boulder(d, cx, cy, r, base, rim):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=base, outline=P["outline"])
    d.arc([cx - r + 1, cy - r + 1, cx + r - 1, cy + r - 1], 200, 290, fill=rim)
    d.point((cx - r // 2, cy - r // 2), fill=rim)

# ---------- outdoor scene used by key art and endings ----------
def scene(sky=("night_top", "night_low"), sea=("sea", "sea_dark", "sea_light"), moon=True, moon_pos=(168, 38),
          sun=None, boulders="stacked", den="glow", hill_cats=3, island_cats=2, shore_groups=None, seed=7,
          cliff_broken=False, memorial=False, stars=True, dark=1.0, terrain=0.62):
    W, H = 320, 180
    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), P["night"])
    d = ImageDraw.Draw(img)
    horizon = 116
    stepped_sky(d, W, 0, horizon, P[sky[0]], P[sky[1]], steps=8)
    if stars:
        for _ in range(70):
            x, y = rnd.randrange(W), rnd.randrange(horizon - 20)
            d.point((x, y), fill=P["moon_dim"] if rnd.random() < 0.7 else P["moon"])
    if moon:
        mx, my = moon_pos
        for rr, c in ((22, lerp(P[sky[0]], P["moon"], 0.12)), (18, lerp(P[sky[0]], P["moon"], 0.22))):
            for yy in range(my - rr, my + rr + 1):
                for xx in range(mx - rr, mx + rr + 1):
                    if (xx - mx) ** 2 + (yy - my) ** 2 <= rr * rr and (xx + yy) % 2 == 0:
                        d.point((xx, yy), fill=c)
        d.ellipse([mx - 12, my - 12, mx + 12, my + 12], fill=P["moon"])
        for (ox, oy, r) in ((-4, -3, 3), (4, 4, 2), (-2, 6, 2)):
            d.ellipse([mx + ox - r, my + oy - r, mx + ox + r, my + oy + r], fill=P["moon_dim"])
    if sun:
        sx, sy, sc = sun
        d.ellipse([sx - 14, sy - 14, sx + 14, sy + 14], fill=P[sc])
    # sea
    d.rectangle([0, horizon, W, H], fill=P[sea[0]])
    for y in range(horizon + 3, H, 4):
        for x in range(rnd.randrange(6), W, rnd.randint(9, 15)):
            d.line([x, y, x + rnd.randint(2, 5), y], fill=P[sea[1]])
    if moon or sun:
        rx = (moon_pos[0] if moon else sun[0])
        rc = P["moon"] if moon else P[sun[2]]
        for i, y in enumerate(range(horizon + 2, H, 3)):
            wdt = 3 + i * 1.3
            off = rnd.randint(-2, 2)
            if rnd.random() < 0.85:
                d.line([rx - wdt / 2 + off, y, rx + wdt / 2 + off, y], fill=rc if i < 8 else P[sea[2]])

    # island (right): tall cliff facing left
    bs = 6
    isl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    heights = [0] * 34 + [9, 12, 13, 13, 13, 12, 12, 11, 11, 10, 10, 9, 9, 8, 8, 7, 6, 6, 5, 4, 4, 3, 3]
    if cliff_broken:
        heights = [0] * 34 + [5, 7, 9, 10, 11, 11, 11, 11, 10, 10, 10, 9, 9, 8, 8, 7, 6, 6, 5, 4, 4, 3, 3]
    block_terrain(isl, heights, bs, horizon + 8, rnd)
    img.alpha_composite(shade(isl, terrain))
    top_y = horizon + 8 - 13 * bs  # cliff top
    cx0 = 34 * bs + 6
    if boulders == "stacked":
        for (ox, oy, r) in ((4, -6, 6), (16, -6, 6), (28, -5, 5), (10, -16, 6), (22, -15, 5), (16, -25, 5)):
            boulder(d, cx0 + ox, top_y + oy, r, P["stone_light"], P["moon"])
    elif boulders == "fallen":
        for (ox, oy, r) in ((-20, 64, 6), (-34, 70, 5), (-48, 66, 7), (-10, 72, 5), (-60, 74, 4), (-26, 58, 4)):
            boulder(d, cx0 + ox, top_y + oy, r, P["stone"], P["moon_dim"])
    elif boulders == "beach":
        for i, ox in enumerate(range(130, 200, 13)):
            boulder(d, ox, horizon + 10 + (i % 2), 5, P["stone"], P["moon"])
    if island_cats:
        for i in range(island_cats):
            stamp(d, CAT_SIT, cx0 + 36 + i * 9, top_y - 8 + (1 if i else 0), P["outline"], flip=True, mark=P["rival_light"])

    # hill (left)
    hill = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hh = [11, 11, 11, 10, 10, 10, 9, 9, 8, 7, 6, 5, 4, 3, 2, 1]
    block_terrain(hill, hh, bs, H, rnd)
    img.alpha_composite(shade(hill, terrain))
    hd = ImageDraw.Draw(img)
    hill_top = H - 11 * bs
    # den mouth
    dx, dy = 18, H - 6 * bs
    if den == "glow":
        hd.rectangle([dx, dy, dx + 18, dy + 14], fill=P["stone_deep"])
        hd.rectangle([dx + 2, dy + 2, dx + 16, dy + 14], fill=P["ember"])
        hd.rectangle([dx + 5, dy + 5, dx + 13, dy + 14], fill=P["fire"])
        hd.rectangle([dx + 7, dy + 8, dx + 11, dy + 14], fill=P["fire_hot"])
    elif den == "buried":
        hd.rectangle([dx, dy, dx + 18, dy + 14], fill=P["stone_deep"])
        for (ox, oy, r) in ((4, 10, 5), (13, 8, 6), (9, 2, 4), (20, 12, 4)):
            boulder(hd, dx + ox, dy + oy, r, P["stone"], P["moon_dim"])
    if hill_cats:
        for i in range(hill_cats):
            stamp(hd, CAT_SIT, 22 + i * 10, hill_top - 8, P["outline"], mark=P["player_light"])
    if memorial:
        for i in range(6):
            stamp(hd, CAT_SIT, 8 + i * 9, hill_top - 8, P["outline"], flip=i >= 3, mark=P["player_light"])
        for (ox, oy, w) in ((0, 0, 9), (1, -3, 7), (2, -6, 5), (3, -8, 3)):
            hd.rectangle([34 + ox, hill_top - 2 + oy, 34 + ox + w, hill_top + oy], fill=P["stone_light"], outline=P["outline"])
        hd.rectangle([37, hill_top - 12, 38, hill_top - 11], fill=P["fire"])
    if shore_groups:
        for (gx, gy, n, mark, flip) in shore_groups:
            for i in range(n):
                stamp(hd, CAT_SIT, gx + i * 9, gy, P["outline"], flip=flip, mark=P[mark])
    # foreground grass strip
    for x in range(0, W, 1):
        if rnd.random() < 0.6:
            hd.line([x, H - 1, x, H - 1 - rnd.randint(1, 3)], fill=P["moss_dark"])
    if dark != 1.0:
        shade(img, dark)
    return img

# ---------- Leader's Den interior ----------
def den_bg(seed=3):
    W, H = 320, 180
    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), P["stone_dark"])
    d = ImageDraw.Draw(img)
    bs = 16
    floor_y = 112
    for by in range(0, floor_y, bs):
        off = (bs // 2) if (by // bs) % 2 else 0
        for bx in range(-off, W, bs):
            c = rnd.choice([P["stone"], P["stone"], P["stone_dark"], P["stone_light"]])
            d.rectangle([bx, by, bx + bs - 1, by + bs - 1], fill=c)
            d.line([bx, by + bs - 1, bx + bs - 1, by + bs - 1], fill=P["stone_deep"])
            d.line([bx + bs - 1, by, bx + bs - 1, by + bs - 1], fill=P["stone_deep"])
            d.line([bx, by, bx + bs - 2, by], fill=lerp(c, P["white"], 0.15))
            for _ in range(2):
                d.point((bx + rnd.randint(2, 13), by + rnd.randint(2, 13)), fill=lerp(c, P["outline"], 0.3))
    # cave mouth
    mx0, mx1, my1 = 196, 268, 96
    mouth = [(mx0, my1), (mx0, 40), (mx0 + 8, 24), (mx0 + 24, 14), (mx1 - 24, 14), (mx1 - 8, 24), (mx1, 40), (mx1, my1)]
    sky = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sky)
    stepped_sky(sd, W, 0, 80, P["night_top"], P["night_low"], 5)
    sd.rectangle([0, 80, W, H], fill=P["sea"])
    for y in range(83, 100, 3):
        sd.line([228, y, 236, y], fill=P["moon"])
    for _ in range(18):
        sd.point((rnd.randint(mx0, mx1), rnd.randint(16, 70)), fill=P["moon_dim"])
    sd.ellipse([238, 30, 248, 40], fill=P["moon"])
    # distant island with boulders in the cave mouth
    sd.polygon([(250, 80), (252, 62), (268, 60), (270, 80)], fill=P["stone_dark"])
    for (x, y) in ((254, 58), (260, 58), (257, 54)):
        sd.ellipse([x - 2, y - 2, x + 2, y + 2], fill=P["stone_light"])
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).polygon(mouth, fill=255)
    img.paste(sky, (0, 0), Image.composite(sky, Image.new("RGBA", (W, H)), mask).split()[3])
    d.line(mouth, fill=P["stone_deep"], width=2)
    # floor
    for fy in range(floor_y, H, 8):
        off = 4 if (fy // 8) % 2 else 0
        for fx in range(-off, W, 16):
            c = rnd.choice([P["dirt"], P["brown_dark"], P["dirt"]])
            d.rectangle([fx, fy, fx + 15, fy + 7], fill=c)
            d.line([fx, fy + 7, fx + 15, fy + 7], fill=P["outline"])
    d.rectangle([0, floor_y - 2, W, floor_y], fill=P["stone_deep"])
    # banner (woven grass) with blue paw
    bx, by = 150, 20
    d.rectangle([bx - 2, by - 2, bx + 34, by], fill=P["brown_dark"])
    d.rectangle([bx, by, bx + 32, by + 44], fill=P["moss_dark"])
    for y in range(by, by + 44, 3):
        d.line([bx, y, bx + 32, y], fill=P["moss"])
    for x in range(bx, bx + 33, 4):
        d.line([x, by, x, by + 44], fill=P["moss_dark"])
    d.polygon([(bx, by + 44), (bx + 16, by + 52), (bx + 32, by + 44)], fill=P["moss_dark"])
    pc = P["player_light"]
    d.ellipse([bx + 10, by + 22, bx + 22, by + 32], fill=pc)
    for (tx, ty) in ((bx + 8, by + 16), (bx + 13, by + 12), (bx + 19, by + 12), (bx + 24, by + 16)):
        d.ellipse([tx - 2, ty - 2, tx + 2, ty + 2], fill=pc)
    # moon stone on ledge
    d.rectangle([272, 90, 316, 112], fill=P["stone_dark"])
    d.line([272, 90, 316, 90], fill=P["stone_light"])
    d.ellipse([282, 68, 304, 90], fill=P["moon_dim"])
    d.ellipse([285, 70, 300, 85], fill=P["moon"])
    for i in range(0, 360, 30):
        pass
    # fire
    fx, fy = 112, 114
    for (x0, x1) in ((fx - 12, fx + 12), (fx - 9, fx + 9)):
        d.line([x0, fy + 6, x1, fy + 2], fill=P["brown"], width=3)
        d.line([x0, fy + 2, x1, fy + 6], fill=P["brown_dark"], width=3)
    for r in range(4):
        d.rectangle([fx - 14 + r * 8, fy + 7, fx - 9 + r * 8, fy + 10], fill=P["stone_light"], outline=P["outline"])
    flame = [(fx - 8, fy + 4), (fx - 7, fy - 6), (fx - 3, fy - 2), (fx - 1, fy - 14), (fx + 3, fy - 4), (fx + 6, fy - 9), (fx + 8, fy + 4)]
    d.polygon(flame, fill=P["ember"])
    d.polygon([(fx - 5, fy + 4), (fx - 2, fy - 6), (fx + 1, fy - 1), (fx + 4, fy - 5), (fx + 5, fy + 4)], fill=P["fire"])
    d.polygon([(fx - 2, fy + 4), (fx, fy - 2), (fx + 2, fy + 4)], fill=P["fire_hot"])
    # warm light: quantised multiplier by distance from fire, plus darkening at edges
    px = img.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            dist = ((x - fx) ** 2 + ((y - fy) * 1.4) ** 2) ** 0.5
            lvl = 4 - min(4, int(dist / 34))  # 0..4 stepped
            inside_mouth = mask.getpixel((x, y)) > 0
            if inside_mouth:
                continue
            warm = lvl / 4
            dark = 0.55 + 0.45 * warm
            r = min(255, int(r * dark + 40 * warm * 0.6))
            g = min(255, int(g * dark + 20 * warm * 0.6))
            b = int(b * dark * (1 - 0.25 * warm))
            px[x, y] = (r, g, b, a)
    # embers
    for _ in range(10):
        d.point((fx + rnd.randint(-10, 10), fy - rnd.randint(16, 34)), fill=P["fire"])
    return img

# ---------- portraits 32x32 ----------
def outline_layer(fig):
    a = fig.split()[3]
    grown = a.filter(ImageFilter.MaxFilter(3))
    ol = Image.new("RGBA", fig.size, P["outline"])
    base = Image.new("RGBA", fig.size, (0, 0, 0, 0))
    base.paste(ol, (0, 0), grown)
    base.alpha_composite(fig)
    return base

def portrait(species, pelt, dark, pattern="solid", eye="#C8D86A", feats=(), seed=1, cutout=False):
    S = 32
    rnd = random.Random(seed)
    bg = Image.new("RGBA", (S, S), P["bg"])
    bd = ImageDraw.Draw(bg)
    bd.ellipse([3, 3, 29, 33], fill=P["bg2"])
    fig = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(fig)
    kit = "kit" in feats
    pc, dc = P[pelt], P[dark]
    # body / chest
    if kit:
        d.polygon([(9, 31), (10, 27), (14, 25), (21, 25), (24, 28), (25, 31)], fill=pc)
    else:
        d.polygon([(5, 31), (7, 23), (12, 19), (21, 19), (25, 23), (27, 31)], fill=pc)
    if species == "cat":
        hb = (8, 9, 26, 25) if kit else (9, 6, 26, 19)
        ears = ([(hb[0] + 1, hb[1] + 4), (hb[0] + 2, hb[1] - 5), (hb[0] + 7, hb[1] + 1)],
                [(hb[2] - 8, hb[1] + 1), (hb[2] - 2, hb[1] - 5), (hb[2] - 1, hb[1] + 5)])
        if "notch" in feats:
            ears = (ears[0], [(hb[2] - 8, hb[1] + 1), (hb[2] - 4, hb[1] - 3), (hb[2] - 3, hb[1] - 1), (hb[2] - 1, hb[1] + 5)])
        for e in ears:
            d.polygon(e, fill=pc)
        d.ellipse(hb, fill=pc)
        d.rectangle([hb[0] + 1, hb[1] + 7, hb[2] - 1, hb[3] - 3], fill=pc)  # boxier cheeks
        # inner ears
        d.point((hb[0] + 3, hb[1] - 1), fill=P["pink"]); d.point((hb[0] + 3, hb[1]), fill=P["pink"])
        d.point((hb[2] - 3, hb[1] - 1), fill=P["pink"]); d.point((hb[2] - 3, hb[1]), fill=P["pink"])
        muz = (hb[0] + 8, hb[1] + 8, hb[2] - 1, hb[3] - 1)
        nose = (hb[2] - 3, hb[1] + 9)
        eyes = ((hb[0] + 5, hb[1] + 5), (hb[0] + 11, hb[1] + 5))
    else:
        hb = (7, 9, 22, 24) if kit else (8, 7, 22, 19)
        d.ellipse(hb, fill=pc)
        d.rounded_rectangle([hb[2] - 4, hb[1] + 5, hb[2] + 7, hb[3] - 1], radius=2, fill=pc)  # muzzle
        if "floppy" in feats:
            for e in ([(hb[0] + 1, hb[1] + 1), (hb[0] + 6, hb[1] - 1), (hb[0] + 4, hb[1] + 11), (hb[0] - 1, hb[1] + 10)],):
                d.polygon(e, fill=dc)
        else:
            for e in ([(hb[0] + 1, hb[1] + 3), (hb[0] + 2, hb[1] - 6), (hb[0] + 7, hb[1] + 1)],
                      [(hb[0] + 7, hb[1] + 1), (hb[0] + 10, hb[1] - 6), (hb[0] + 12, hb[1] + 2)]):
                d.polygon(e, fill=pc)
        muz = (hb[2] - 3, hb[1] + 8, hb[2] + 7, hb[3] - 1)
        nose = (hb[2] + 5, hb[1] + 5)
        eyes = ((hb[0] + 5, hb[1] + 4), (hb[0] + 10, hb[1] + 4))
    # pattern, clipped to figure
    mask = fig.split()[3]
    pat = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pat)
    if pattern == "tabby":
        for y in range(hb[1] + 1, hb[1] + 5, 2):
            pd.line([hb[0] + 5, y, hb[0] + 10, y], fill=dc)
        for y in range(22, 32, 3):
            pd.line([0, y, S, y], fill=dc)
        pd.line([hb[0], hb[1] + 9, hb[0] + 3, hb[1] + 9], fill=dc)
    elif pattern == "patch":
        pd.ellipse([3, 21, 13, 31], fill=dc)
        pd.ellipse([hb[0] - 1, hb[1] - 2, hb[0] + 7, hb[1] + 6], fill=dc)
    # shading on lower-left
    pd.polygon([(0, 26), (12, 31), (0, 31)], fill=dc)
    pd.line([hb[0] + 1, hb[3] - 1, hb[0] + 6, hb[3] - 1], fill=dc)
    fig.paste(pat, (0, 0), Image.composite(pat, Image.new("RGBA", (S, S)), mask).split()[3])
    d = ImageDraw.Draw(fig)
    # muzzle light patch and chest
    mc = P["white"] if "white_muzzle" in feats else lerp(pc, P["cream"], 0.55)
    d.ellipse(muz, fill=mc)
    d.polygon([(14, 31), (16, 22), (20, 22), (22, 31)], fill=lerp(pc, P["cream"], 0.45))
    # eyes
    ec = hx(eye)
    big = kit
    for (ex, ey) in eyes:
        if "sleepy" in feats:
            d.line([ex, ey + 1, ex + 2, ey + 1], fill=P["outline"])
            d.point((ex + 1, ey), fill=ec)
            continue
        w = 3 if big else 2
        d.rectangle([ex, ey, ex + w - 1, ey + w - 1 + (1 if big else 0)], fill=ec)
        d.line([ex + w - 1, ey, ex + w - 1, ey + w - 1 + (1 if big else 0)], fill=P["outline"])
        d.point((ex, ey), fill=P["white"])
    # nose + mouth
    ncol = P["outline"] if species == "dog" else P["pink"]
    d.rectangle([nose[0], nose[1], nose[0] + 1, nose[1]], fill=ncol)
    d.point((nose[0], nose[1] + 2), fill=P["outline"])
    d.point((nose[0] - 1, nose[1] + 3), fill=P["outline"])
    # role features
    if "scar" in feats:
        d.line([eyes[1][0] + 1, eyes[1][1] - 2, nose[0] - 1, nose[1] + 1], fill=P["pink"])
    if "mark_blue" in feats:
        d.line([7, 26, 11, 22], fill=P["player"], width=2)
        d.line([9, 28, 13, 24], fill=P["player_light"])
    if "mark_purple" in feats:
        mx = eyes[0][0] + 3
        d.rectangle([mx, hb[1] + 1, mx + 1, hb[1] + 3], fill=P["rival_light"])
        d.point((mx - 1, hb[1] + 2), fill=P["rival"]); d.point((mx + 2, hb[1] + 2), fill=P["rival"])
    if "leaf" in feats:
        d.polygon([(hb[0] + 1, hb[1] + 10), (hb[0] + 4, hb[1] + 8), (hb[0] + 4, hb[1] + 11)], fill=P["moss_light"])
    if "herbs" in feats:
        d.line([nose[0] - 4, nose[1] + 4, nose[0] + 5, nose[1] + 2], fill=P["herb_dark"], width=1)
        for (ox, oy) in ((-3, 3), (0, 5), (3, 2), (5, 4), (1, 1)):
            d.point((nose[0] + ox, nose[1] + oy), fill=P["herb"])
    if "bristle" in feats:
        for x in range(8, 24, 3):
            d.point((x, 19), fill=dc)
    fig = outline_layer(fig)
    if cutout:
        return fig
    bg.alpha_composite(fig)
    return bg

ROLES_CAT = [
    ("Scout", dict(species="cat", pelt="grey", dark="grey_dark", pattern="tabby", feats=("leaf",))),
    ("Deputy", dict(species="cat", pelt="ginger", dark="ginger_dark", pattern="tabby", eye="#7FC6E0", feats=("mark_blue",))),
    ("Elder", dict(species="cat", pelt="grey_dark", dark="black_light", feats=("white_muzzle", "sleepy"))),
    ("Healer", dict(species="cat", pelt="brown", dark="brown_dark", pattern="patch", eye="#E0B85A", feats=("herbs",))),
    ("Warrior", dict(species="cat", pelt="black", dark="outline", eye="#E8D04A", feats=("notch", "scar", "bristle"))),
    ("Kit", dict(species="cat", pelt="cream", dark="ginger", pattern="patch", eye="#8FD0E8", feats=("kit",))),
    ("Envoy (Far-Marsh)", dict(species="cat", pelt="black_light", dark="black", eye="#B48FE0", feats=("mark_purple",))),
]
ROLES_DOG = [
    ("Scout", dict(species="dog", pelt="grey", dark="grey_dark", feats=("leaf",))),
    ("Deputy", dict(species="dog", pelt="ginger", dark="ginger_dark", eye="#7FC6E0", feats=("mark_blue",))),
    ("Elder", dict(species="dog", pelt="brown", dark="brown_dark", eye="#C9A060", feats=("white_muzzle", "sleepy", "floppy"))),
    ("Healer", dict(species="dog", pelt="cream", dark="brown", pattern="patch", eye="#7A5030", feats=("herbs", "floppy"))),
    ("Warrior", dict(species="dog", pelt="black", dark="outline", eye="#E8D04A", feats=("scar", "bristle"))),
    ("Pup", dict(species="dog", pelt="ginger", dark="ginger_dark", pattern="patch", eye="#5A3A20", feats=("kit", "floppy"))),
    ("Envoy (Far-Marsh)", dict(species="dog", pelt="black_light", dark="black", eye="#B48FE0", feats=("mark_purple",))),
]


# ---------- valley scene: two camps face each other across a river, each under the other's ridge ----------
P["rival_fire"] = hx("#B48FE0"); P["rival_fire_hot"] = hx("#E6D4FF"); P["rival_ember"] = hx("#6A4C96")
CAT_COL = {"hilltop": ["ginger", "grey", "ginger_dark"], "farmarsh": ["grey", "cream", "grey_dark"]}

def cave(d, x, y, hot, mid, ember, buried=False):
    d.rectangle([x, y, x + 18, y + 16], fill=P["stone_deep"])
    if buried:
        for (ox, oy, r) in ((4, 12, 5), (13, 10, 6), (9, 4, 4), (20, 14, 4)):
            boulder(d, x + ox, y + oy, r, P["stone"], P["moon_dim"])
        return
    d.rectangle([x + 2, y + 3, x + 16, y + 16], fill=ember)
    d.rectangle([x + 5, y + 6, x + 13, y + 16], fill=mid)
    d.rectangle([x + 7, y + 9, x + 11, y + 16], fill=hot)

def valley_scene(sky=("night_top", "night_low"), moon=True, moon_pos=(160, 40), sun=None, stars=True,
                 left="stacked", right="stacked", beach=False, left_cats=2, right_cats=2, left_fire=True,
                 memorial=False, terrain=0.62, dark=1.0, seed=11, water=("sea", "sea_dark", "sea_light"),
                 left_broken=False, bank_pair=False):
    W, H = 320, 180
    rnd = random.Random(seed)
    img = Image.new("RGBA", (W, H), P["night"])
    d = ImageDraw.Draw(img)
    horizon = 118
    stepped_sky(d, W, 0, horizon, P[sky[0]], P[sky[1]], steps=8)
    if stars:
        for _ in range(70):
            d.point((rnd.randrange(W), rnd.randrange(horizon - 30)), fill=P["moon_dim"] if rnd.random() < 0.7 else P["moon"])
    if moon:
        mx, my = moon_pos
        for rr, c in ((22, lerp(P[sky[0]], P["moon"], 0.12)), (18, lerp(P[sky[0]], P["moon"], 0.22))):
            for yy in range(my - rr, my + rr + 1):
                for xx in range(mx - rr, mx + rr + 1):
                    if (xx - mx) ** 2 + (yy - my) ** 2 <= rr * rr and (xx + yy) % 2 == 0:
                        d.point((xx, yy), fill=c)
        d.ellipse([mx - 12, my - 12, mx + 12, my + 12], fill=P["moon"])
        for (ox, oy, r) in ((-4, -3, 3), (4, 4, 2), (-2, 6, 2)):
            d.ellipse([mx + ox - r, my + oy - r, mx + ox + r, my + oy + r], fill=P["moon_dim"])
    if sun:
        sx, sy, sc = sun
        d.ellipse([sx - 14, sy - 14, sx + 14, sy + 14], fill=P[sc])
    # distant hills close the valley, so it reads as a river, not a sea
    import math
    hill_col = lerp(P[sky[1]], P["outline"], 0.55)
    for x in range(W):
        h = int(9 + 6 * math.sin(x / 23.0 + seed) + 3 * math.sin(x / 9.0 + 1))
        h = (h // 3) * 3
        d.line([x, horizon - h, x, horizon], fill=hill_col)
    d.rectangle([0, horizon, W, H], fill=P[water[0]])
    for y in range(horizon + 3, H, 4):
        for x in range(rnd.randrange(6), W, rnd.randint(9, 15)):
            d.line([x, y, x + rnd.randint(2, 5), y], fill=P[water[1]])
    if moon or sun:
        rx = moon_pos[0] if moon else sun[0]
        rc = P["moon"] if moon else P[sun[2]]
        for i, y in enumerate(range(horizon + 2, H, 3)):
            wdt = 3 + i * 1.1
            if rnd.random() < 0.85:
                d.line([rx - wdt / 2 + rnd.randint(-2, 2), y, rx + wdt / 2, y], fill=rc if i < 8 else P[water[2]])
    bs = 6
    # LEFT: Little Ridge, towers over Hilltop's camp at its foot
    lh = [16, 16, 16, 16, 16, 16, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1]
    if left_broken:
        lh = [9, 9, 10, 11, 12, 12, 11, 10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1]
    L = Image.new("RGBA", (W, H), (0, 0, 0, 0)); block_terrain(L, lh, bs, H, rnd)
    img.alpha_composite(shade(L, terrain))
    # RIGHT: Pine Ridge, towers over Far-Marsh's camp
    rh = [1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 12, 12, 12, 12, 12, 12]
    R = Image.new("RGBA", (W, H), (0, 0, 0, 0)); block_terrain(R, rh, bs, H, rnd)
    R = R.transform(R.size, Image.AFFINE, (1, 0, 0, 0, 1, 0))
    img.alpha_composite(shade(R, terrain), (W - len(rh) * bs, 0))
    d = ImageDraw.Draw(img)
    # foreground banks (camp floors)
    for (x0, x1) in ((0, 150), (W - 150, W)):
        for x in range(x0, x1, bs):
            edge = (x < 60) or (x > W - 60) or True
            h = 3 if (x < 100 or x > W - 100) else 2
            for r in range(h):
                y = H - (r + 1) * bs
                if r == h - 1:
                    d.rectangle([x, y, x + bs - 1, y + bs - 1], fill=shade(Image.new("RGBA", (1, 1), P["dirt"]), terrain).getpixel((0, 0)))
                    d.rectangle([x, y, x + bs - 1, y + 1], fill=shade(Image.new("RGBA", (1, 1), P["moss"]), terrain).getpixel((0, 0)))
                else:
                    d.rectangle([x, y, x + bs - 1, y + bs - 1], fill=shade(Image.new("RGBA", (1, 1), P["dirt"]), 0.5 * terrain + 0.2).getpixel((0, 0)))
    # camps: cave mouth in each cliff, fire in front
    cave(d, 26, H - 48, P["fire_hot"], P["fire"], P["ember"], buried=(left == "fallen"))
    if not left_fire and left != "fallen":
        d.rectangle([28, H - 45, 42, H - 32], fill=P["stone_deep"])
    cave(d, W - 44, H - 48, P["rival_fire_hot"], P["rival_fire"], P["rival_ember"])
    # boulders
    def stack(cx, top, rr_col, rim):
        for (ox, oy, r) in ((0, -6, 6), (12, -6, 6), (24, -5, 5), (6, -16, 6), (18, -15, 5), (12, -25, 5)):
            boulder(d, cx + ox, top + oy, r, P[rr_col], P[rim])
    l_top = H - lh[1] * bs
    r_top = H - 12 * bs
    if left == "stacked": stack(8, l_top, "stone_light", "moon")
    if right == "stacked": stack(W - 44, r_top, "stone_light", "moon")
    if left == "fallen":
        for (ox, oy, r) in ((50, 40, 6), (62, 46, 5), (36, 52, 7), (76, 52, 4), (20, 56, 5)):
            boulder(d, ox, H - 20 + oy - 40, r, P["stone"], P["moon_dim"])
    if beach:
        for ox in (108, 120, 132, 188, 200, 212):
            boulder(d, ox, H - 3 * bs - 4, 5, P["stone"], P["moon"])
    # cats: camp cats on their banks, boulder-keepers on the ridge tops
    def cats(group, n, x, y, flip, mark):
        cols = CAT_COL[group]
        for i in range(n):
            stamp(d, CAT_SIT, x + i * 9 * (-1 if flip else 1), y, P[cols[i % 3]], flip=flip, mark=P[mark])
    bank_y = H - 3 * bs - 9
    if bank_pair:
        cats("hilltop", left_cats, 56, bank_y + 3, False, "player_light")
        cats("farmarsh", right_cats, W - 56 - 7, bank_y + 3, True, "rival_light")
    else:
        if left_cats: cats("hilltop", left_cats, 62, bank_y, False, "player_light")
        if right_cats: cats("farmarsh", right_cats, W - 62 - 7, bank_y, True, "rival_light")
    if memorial:
        for i in range(6):
            stamp(d, CAT_SIT, 70 + i * 9, bank_y, P[CAT_COL["hilltop"][i % 3]], flip=i >= 3, mark=P["player_light"])
        for (ox, oy, w) in ((0, 0, 9), (1, -3, 7), (2, -6, 5), (3, -8, 3)):
            d.rectangle([89 + ox, bank_y + 8 + oy - 1, 89 + ox + w, bank_y + 8 + oy], fill=P["stone_light"], outline=P["outline"])
        d.rectangle([92, bank_y - 6, 93, bank_y - 5], fill=P["fire"])
    # keepers beside the stacks (Far-Marsh's on Little Ridge, Hilltop's on Pine Ridge)
    if left == "stacked":
        stamp(d, CAT_SIT, 50, H - lh[8] * bs - 8, P["grey"], flip=False, mark=P["rival_light"])
    if right == "stacked":
        stamp(d, CAT_SIT, W - 62, H - rh[11] * bs - 8, P["ginger"], flip=True, mark=P["player_light"])
    for x in range(0, W):
        if rnd.random() < 0.6:
            d.line([x, H - 1, x, H - 1 - rnd.randint(1, 3)], fill=P["moss_dark"])
    if dark != 1.0:
        shade(img, dark)
    return img

def font(size, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    return ImageFont.truetype(path, size)

def pixel_text(text, size, col, scale):
    """Render text without anti-aliasing at small size, then scale: a pixel-font look."""
    f = font(size, bold=True)
    tmp = Image.new("RGBA", (len(text) * size + 8, size * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    d.fontmode = "1"
    d.text((1, 0), text, font=f, fill=col)
    bbox = tmp.getbbox()
    tmp = tmp.crop(bbox) if bbox else tmp
    return up(tmp, scale)

def sheet(roles, title, path):
    k, pad, lab = 8, 24, 36
    tile = 32 * k
    W = len(roles) * (tile + pad) + pad
    H = tile + pad * 2 + lab + 50
    img = Image.new("RGBA", (W, H), P["outline"])
    d = ImageDraw.Draw(img)
    d.text((pad, 14), title, font=font(24, True), fill=P["moon"])
    for i, (name, kw) in enumerate(roles):
        p = up(portrait(seed=i, **kw), k)
        x = pad + i * (tile + pad)
        img.alpha_composite(p, (x, 56))
        d.text((x, 56 + tile + 10), name, font=font(20, True), fill=P["cream"])
    img.save(path)
    return img

# ---------- meter icons 16x16 ----------
ICONS = {
    "food": ["................",
             "................",
             "................",
             "................",
             "......aaaaa.....",
             "...aaabbbbbaa.c.",
             "..abbbbbbbbbbacc",
             ".abkbbbbbbbbbbac",
             ".abbbbbbbbbbbbac",
             "..abbbdbdbdbbacc",
             "...aaabbbbbaa.c.",
             "......aaaaa.....",
             "................",
             "................",
             "................",
             "................"],
    "unity": ["................",
              ".....a.a.a......",
              ".....a.a.a......",
              "......aaa.......",
              ".....aaaaa......",
              "......aaa.......",
              "................",
              ".a.a.a....a.a.a.",
              ".a.a.a....a.a.a.",
              "..aaa......aaa..",
              ".aaaaa....aaaaa.",
              "..aaa......aaa..",
              "................",
              "................",
              "................",
              "................"],
    "strength": ["................",
                 "................",
                 ".bbbbbbbbbbbbbb.",
                 ".baaaaabaaaaaab.",
                 ".baacaabaaacaab.",
                 ".bbbbcbbbbbcbbb.",
                 ".baaaacbaaaacab.",
                 ".baaaaacaaaaacb.",
                 ".bbbbbbcbbbbbcb.",
                 ".baaaaabcaaaaab.",
                 ".baaaaabacaaaab.",
                 ".bbbbbbbbbbbbbb.",
                 ".dddddddddddddd.",
                 "................",
                 "................",
                 "................"],
    "honor": ["................",
              ".......c........",
              "...c.......c....",
              ".....aaaaa......",
              "....abbbbba.....",
              "...abbbdbbba..c.",
              "...abbbbbbba....",
              "...abdbbbbba....",
              "...abbbbbbba....",
              "....abbbdba.....",
              ".c...aaaaa......",
              "....eeeeeee.....",
              "...eeeeeeeee....",
              "................",
              "................",
              "................"],
}
ICON_COLS = {
    "food": dict(a=P["outline"], b=P["stone_light"], c=P["stone_light"], d=P["sea_light"], k=P["outline"]),
    "unity": dict(a=P["player_light"]),
    "strength": dict(a=P["stone"], b=P["stone_deep"], c=P["fire"], d=P["stone_dark"]),
    "honor": dict(a=P["moon_dim"], b=P["moon"], c=P["fire_hot"], d=P["moon_dim"], e=P["stone"]),
}

def icon(name):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(ICONS[name]):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), ICON_COLS[name][ch])
    return img

def icon_sheet(path):
    labels = [("food", "Prey / Food"), ("unity", "Unity / Loyalty"), ("strength", "Borders / Fangs"), ("honor", "Code / Trust")]
    k = 12
    W, H = 4 * (16 * k + 60) + 60, 16 * k + 130
    img = Image.new("RGBA", (W, H), P["bg"])
    d = ImageDraw.Draw(img)
    for i, (n, lab) in enumerate(labels):
        x = 60 + i * (16 * k + 60)
        img.alpha_composite(up(icon(n), k), (x, 30))
        d.text((x, 30 + 16 * k + 20), lab, font=font(22, True), fill=P["cream"])
    img.save(path)

# ---------- gameplay mockup ----------
def mockup(path, den, portrait_img):
    W, H = 1280, 720
    img = up(den, 4).copy()
    d = ImageDraw.Draw(img)
    # top meter bar
    d.rectangle([0, 0, W, 64], fill=(18, 18, 25, 220))
    meters = [("food", "PREY", 50), ("unity", "UNITY", 55), ("strength", "BORDERS", 55), ("honor", "CODE", 50)]
    for i, (n, lab, v) in enumerate(meters):
        x = 24 + i * 270
        img.alpha_composite(up(icon(n), 3), (x, 8))
        img.alpha_composite(pixel_text(lab, 11, P["cream"], 2), (x + 58, 8))
        bx, by = x + 58, 36
        d.rectangle([bx, by, bx + 180, by + 14], fill=P["stone_deep"], outline=P["outline"])
        d.rectangle([bx + 2, by + 2, bx + 2 + int(176 * v / 100), by + 12], fill=P["player_light"] if n != "food" else P["fire"])
        if n in ("food", "strength", "honor"):  # "will change" pips for the hovered choice
            d.rectangle([bx + 186, by + 3, bx + 193, by + 10], fill=P["moon"])
    img.alpha_composite(pixel_text("TURN 1 / 10", 11, P["moon"], 2), (W - 170, 22))
    # speaker
    img.alpha_composite(up(portrait_img, 9), (150, 210))
    # card panel
    cx0, cy0, cx1, cy1 = 40, 488, W - 40, H - 16
    d.rectangle([cx0 - 6, cy0 - 6, cx1 + 6, cy1 + 6], fill=P["stone_deep"])
    d.rectangle([cx0, cy0, cx1, cy1], fill=(28, 30, 42, 255), outline=P["stone_light"], width=3)
    img.alpha_composite(pixel_text("SCOUT", 11, P["fire"], 3), (cx0 + 28, cy0 + 20))
    text = ("I saw Far-Marsh hauling huge boulders up the cliff on Little Island. "
            "The cliff looks straight down on our den. If they push, the rocks will crush us.")
    f = font(25)
    # wrap
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) > cx1 - cx0 - 60:
            lines.append(cur); cur = w
        else:
            cur = t
    lines.append(cur)
    for i, ln in enumerate(lines):
        d.text((cx0 + 28, cy0 + 60 + i * 32), ln, font=f, fill=P["white"])
    choices = ["Raid the island tonight", "Ring the shore with patrols", "Wait and watch"]
    bw = (cx1 - cx0 - 28 * 2 - 2 * 20) // 3
    for i, c in enumerate(choices):
        bx = cx0 + 28 + i * (bw + 20)
        by = cy1 - 74
        hover = i == 1
        d.rectangle([bx, by, bx + bw, by + 58], fill=P["player"] if hover else P["stone_dark"],
                    outline=P["moon"] if hover else P["stone_light"], width=3)
        img.alpha_composite(pixel_text(str(i + 1), 11, P["moon"], 2), (bx + 16, by + 18))
        d.text((bx + 48, by + 16), c, font=font(21, True), fill=P["white"])
    img.save(path)

def tile(path, key):
    crop = key.crop((0, 0, 320, 180))  # full 16:9 so both ridges and both stacks stay in frame
    t = up(crop, 3)
    W, H = t.width + 36, t.height + 36
    img = Image.new("RGBA", (W, H), P["stone_deep"])
    d = ImageDraw.Draw(img)
    for x in range(0, W, 18):
        for y in (0, H - 18):
            d.rectangle([x, y, x + 17, y + 17], fill=P["stone"] if (x // 18) % 2 else P["stone_dark"], outline=P["outline"])
    for y in range(0, H, 18):
        for x in (0, W - 18):
            d.rectangle([x, y, x + 17, y + 17], fill=P["stone"] if (y // 18) % 2 else P["stone_dark"], outline=P["outline"])
    img.alpha_composite(t, (18, 18))
    img.save(path)

if __name__ == "__main__":
    key = valley_scene()
    up(key, 4).save(f"{OUT}/a1-key-art.png")
    den = den_bg()
    up(den, 4).save(f"{OUT}/a2-den-bg.png")
    sheet(ROLES_CAT, "Speakers - cats (32x32 native, shown x8)", f"{OUT}/a3-speakers-cats.png")
    sheet(ROLES_DOG, "Speakers - dogs (32x32 native, shown x8)", f"{OUT}/a4-speakers-dogs.png")
    icon_sheet(f"{OUT}/a5-meter-icons.png")
    up(valley_scene(sky=("dawn_top", "dawn_low"), water=("sea_dark", "sea_dark", "sea"), moon_pos=(250, 30), left="fallen",
                    right="stacked", left_cats=0, right_cats=0, memorial=True, left_broken=True, stars=False, dark=0.8), 4).save(f"{OUT}/a6-ending-landslide.png")
    up(valley_scene(sky=("gold_top", "gold_low"), water=("sea", "sea_dark", "fire"), moon=False, sun=(160, 112, "gold_low"),
                    left="none", right="none", left_cats=1, right_cats=0, stars=False, terrain=0.9), 4).save(f"{OUT}/a6-ending-quiet-peace.png")
    up(valley_scene(left="none", right="none", beach=True, left_cats=4, right_cats=4, bank_pair=True), 4).save(f"{OUT}/a6-ending-open-peace.png")
    up(valley_scene(sky=("grey_top", "grey_low"), water=("grey_sea", "sea_dark", "stone_light"), moon=False, left="stacked",
                    right="stacked", left_cats=1, right_cats=1, bank_pair=True, stars=False, dark=0.9, terrain=0.75), 4).save(f"{OUT}/a6-ending-cold-standoff.png")
    scout = portrait(seed=0, cutout=True, **ROLES_CAT[0][1])
    mockup(f"{OUT}/a7-ui-mockup.png", den, scout)
    tile(f"{OUT}/a8-episode-tile.png", key)
    print("done")
