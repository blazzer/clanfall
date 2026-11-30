"""Placeholder art for a new episode by pointing at another episode's finished images (no copies).

    python3 tools/art/reuse_placeholder.py <newEpisodeId> <sourceEpisodeId> [companion=sourceCompanion ...] [leader:faction=sourceFaction ...] [ending:id=sourceEnding ...]

Writes art/<new>/out/manifest.json with review.status "draft" and source "placeholder-reuse". Paths are
relative ("../<source>/file.png"), so the browser loads the source image and nothing is duplicated. Draft
manifests only load in dev, so placeholders never ship. Replace them by running the normal artkit flow
(plan -> generate -> process) from art/<new>/direction.json; `process` overwrites this manifest.
Unmapped companions, leaders and endings are assigned from the source in order, cycling.
"""
import json, sys, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]


def episode(eid):
    for p in (ROOT / "episodes").glob(f"*/{eid}.json"):
        return json.loads(p.read_text(encoding="utf-8"))
    raise SystemExit(f"no episode {eid}")


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    new, src = argv[0], argv[1]
    maps = {"comp": {}, "leader": {}, "ending": {}}
    for a in argv[2:]:
        kind, _, rest = a.partition(":") if ":" in a else ("comp", "", a)
        k, _, v = rest.partition("=")
        maps[kind][k] = v
    sm = json.loads((ROOT / "art" / src / "out" / "manifest.json").read_text(encoding="utf-8"))
    sa = sm["assets"]
    ep = episode(new)
    rel = lambda f: f"../{src}/{f}"

    def pick(table, key, pool, i):
        k = table.get(key) or (pool[i % len(pool)] if pool else None)
        return k

    sp = sorted(sa.get("portraits", {}))
    portraits = {}
    for i, c in enumerate(ep.get("companions", [])):
        k = pick(maps["comp"], c["id"], sp, i)
        if k:
            portraits[c["id"]] = {s: rel(f) for s, f in sa["portraits"][k].items()}
    sl = sorted(sa.get("leaders", {}))
    leaders = {}
    for i, f in enumerate([f for f in ep["factions"] if f["id"] != "player"]):
        k = pick(maps["leader"], f["id"], sl, i)
        if k:
            leaders[f["id"]] = rel(sa["leaders"][k])
    se = sorted(sa.get("endings", {}))
    endings = {}
    for i, e in enumerate([e for e in ep["endings"] if not e.get("collapseMeter")]):
        k = pick(maps["ending"], e["id"], se, i)
        if k:
            endings[e["id"]] = rel(sa["endings"][k])
    out = {
        "episodeId": new,
        "source": "placeholder-reuse",
        "placeholderFrom": src,
        "generated": datetime.datetime.now().isoformat(timespec="seconds"),
        "complete": False,
        "assets": {"keyArt": rel(sa["keyArt"]), "den": rel(sa["den"]), "portraits": portraits, "leaders": leaders, "endings": endings},
        "review": {"status": "draft", "notes": f"Placeholder: reuses {src} images. Regenerate from art/{new}/direction.json."},
    }
    d = ROOT / "art" / new / "out"
    d.mkdir(parents=True, exist_ok=True)
    (d / "manifest.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {d / 'manifest.json'} (placeholder from {src})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
