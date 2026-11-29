#!/usr/bin/env python3
"""Local art admin panel for Clanfall. Run:  python tools/art/admin.py   (opens http://127.0.0.1:8787)

Review generated art, regenerate single images, edit direction.json, run plan/generate/process and approve.
It only ever runs tools/art/artkit.py with a fixed set of commands. It binds to 127.0.0.1 only, checks the
Host header and needs a per-run token for every POST, so a web page you open elsewhere cannot drive it.
Never expose it on a network and never deploy it with the game.
"""
import argparse, datetime, json, re, secrets, shutil, subprocess, sys, threading, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "art"
KIT = Path(__file__).resolve().parent / "artkit.py"
TOKEN = secrets.token_urlsafe(16)
JOBS = {}
JOB_LOCK = threading.Lock()
ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
NAME_RE = re.compile(r"^[A-Za-z0-9._-]+$")


def episodes():
    ids = sorted(p.name for p in ART.iterdir() if p.is_dir() and ((p / "direction.json").exists() or p.name == "shared" or (p / "plan.json").exists()))
    return ids


def jload(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return default


def summary(eid):
    d = ART / eid
    m = jload(d / "out" / "manifest.json")
    plan = jload(d / "plan.json")
    inbox = len(list((d / "inbox").glob("*.png"))) if (d / "inbox").exists() else 0
    checks = (m or {}).get("checks", [])
    return {
        "id": eid,
        "planned": len(plan["assets"]) if plan else 0,
        "inbox": inbox,
        "processed": m is not None,
        "complete": bool(m and m.get("complete")),
        "status": ((m or {}).get("review") or {}).get("status", "none" if not m else "draft"),
        "reviewer": ((m or {}).get("review") or {}).get("reviewer"),
        "warn": sum(c["level"] == "warn" for c in checks),
        "fail": sum(c["level"] == "fail" for c in checks),
        "hasDirection": (d / "direction.json").exists() or eid == "shared",
    }


def detail(eid):
    d = ART / eid
    plan = jload(d / "plan.json", {"assets": []})
    m = jload(d / "out" / "manifest.json", {"checks": [], "review": {}})
    out = sorted(f.name for f in (d / "out").glob("*.png")) if (d / "out").exists() else []
    inbox = {f.name for f in (d / "inbox").glob("*.png")} if (d / "inbox").exists() else set()
    stale = {k for k, h in (m.get("prompts") or {}).items()}
    assets = []
    for a in plan["assets"]:
        i = a["id"]
        outs = [f for f in out if f == f"{i}.png" or f.startswith(f"{i}.") or (a["kind"] == "sheet" and f.startswith(i))]
        if a["kind"] == "sheet" and not outs:
            outs = [f for f in out if f.startswith(i.split("-")[0])]
        checks = [c for c in m.get("checks", []) if c["asset"].split(":")[0].split("~")[0] == i or c["asset"].split("~")[0].split(":")[0] == i]
        prompt = ""
        pf = d / "prompts" / a.get("promptFile", "")
        if a.get("promptFile") and pf.exists():
            prompt = pf.read_text(encoding="utf-8")
        stale_hash = bool((m.get("prompts") or {}).get(i)) and m["prompts"][i] != a.get("promptHash")
        assets.append({"id": i, "title": a.get("title", i), "kind": a["kind"], "inbox": f"{i}.png" if f"{i}.png" in inbox else None,
                       "out": outs, "checks": checks, "prompt": prompt, "stale": stale_hash})
    direction = (d / "direction.json").read_text(encoding="utf-8") if (d / "direction.json").exists() else ""
    return {"summary": summary(eid), "assets": assets, "direction": direction,
            "cross": [c for c in m.get("checks", []) if "~" in c["asset"]]}


def run_job(steps, label):
    """steps: list of artkit argv lists, run one after another; stops at the first non-zero exit."""
    if steps and isinstance(steps[0], str):
        steps = [steps]
    jid = secrets.token_hex(4)
    job = {"id": jid, "label": label, "out": "", "done": False, "code": None, "started": datetime.datetime.now().isoformat(timespec="seconds")}
    with JOB_LOCK:
        JOBS[jid] = job

    def work():
        env = {**__import__("os").environ, "PYTHONUNBUFFERED": "1", "PYTHONWARNINGS": "ignore"}
        code = 0
        for argv in steps:
            job["out"] += f"\n$ artkit.py {' '.join(argv)}\n"
            p = subprocess.Popen([sys.executable, str(KIT), *argv], cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=env)
            for line in p.stdout:
                job["out"] += line
            code = p.wait()
            if code:
                break
        job["code"] = code
        job["done"] = True

    threading.Thread(target=work, daemon=True).start()
    return jid


def do_action(body):
    act, eid = body.get("action"), body.get("id")
    if not eid or not ID_RE.fullmatch(eid) or not (ART / eid).is_dir():
        return {"error": "bad episode id"}
    only = body.get("only", [])
    if not isinstance(only, list) or not all(isinstance(x, str) and NAME_RE.fullmatch(x) for x in only):
        return {"error": "bad asset id"}
    if act in ("plan", "process"):
        return {"job": run_job([act, eid], f"{act} {eid}")}
    if act == "generate":
        argv = ["generate", eid]
        if only:
            argv += ["--only", *only, "--force"]
        return {"job": run_job(argv, f"generate {eid} {' '.join(only)}")}
    if act == "regenerate":  # one asset: generate with --force, then process
        if len(only) != 1:
            return {"error": "regenerate needs exactly one asset"}
        keep = ROOT / "_to_delete" / "art-history"
        keep.mkdir(parents=True, exist_ok=True)
        old = ART / eid / "inbox" / f"{only[0]}.png"
        if old.exists():
            shutil.copy2(old, keep / f"{eid}-{only[0]}-{datetime.datetime.now():%H%M%S}.png")
        return {"job": run_job([["generate", eid, "--only", only[0], "--force"], ["process", eid]], f"regenerate {eid} {only[0]}")}
    if act == "approve":
        who = re.sub(r"[^A-Za-z0-9 _.-]", "", body.get("reviewer", "")).strip()
        if not who:
            return {"error": "reviewer name required"}
        return {"job": run_job(["approve", eid, "--reviewer", who], f"approve {eid}")}
    if act == "save-direction":
        try:
            json.loads(body.get("text", ""))
        except Exception as e:
            return {"error": f"not valid JSON: {e}"}
        (ART / eid / "direction.json").write_text(body["text"], encoding="utf-8")
        return {"job": run_job(["plan", eid], f"plan {eid}")}
    return {"error": "unknown action"}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def host_ok(self):
        return (self.headers.get("Host") or "").split(":")[0] in ("127.0.0.1", "localhost")

    def send(self, code, body, ctype="application/json"):
        b = body if isinstance(body, bytes) else (json.dumps(body) if not isinstance(body, str) else body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, {"error": "bad host"})
        path = unquote(urlparse(self.path).path)
        if path == "/":
            html = Path(__file__).with_name("admin.html").read_text(encoding="utf-8").replace("__TOKEN__", TOKEN)
            return self.send(200, html, "text/html; charset=utf-8")
        if path == "/api/episodes":
            return self.send(200, [summary(e) for e in episodes()])
        m = re.fullmatch(r"/api/episode/([a-z0-9-]+)", path)
        if m and (ART / m[1]).is_dir():
            return self.send(200, detail(m[1]))
        m = re.fullmatch(r"/api/job/([0-9a-f]+)", path)
        if m and m[1] in JOBS:
            return self.send(200, JOBS[m[1]])
        m = re.fullmatch(r"/file/([a-z0-9-]+)/(out|inbox)/([A-Za-z0-9._-]+\.png)", path)
        if m:
            f = ART / m[1] / m[2] / m[3]
            if f.exists():
                return self.send(200, f.read_bytes(), "image/png")
        self.send(404, {"error": "not found"})

    def do_POST(self):
        if urlparse(self.path).path != "/api/action":
            return self.send(404, {"error": "not found"})
        if not self.host_ok() or self.headers.get("X-Admin-Token") != TOKEN:
            return self.send(403, {"error": "forbidden"})
        n = int(self.headers.get("Content-Length") or 0)
        if n > 2_000_000:
            return self.send(413, {"error": "too large"})
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self.send(400, {"error": "bad json"})
        self.send(200, do_action(body))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8787)
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), H)
    url = f"http://127.0.0.1:{a.port}/"
    print(f"Clanfall art admin at {url}  (Ctrl+C to stop)")
    if not a.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
