#!/usr/bin/env python3
"""Zip the Vite dist so index.html is at the archive root, and copy it outside dist.

Default output: <repo>/../release/clanfall-itch.zip  (for this worktree that is
/workspace/clanfall/release/clanfall-itch.zip). Override with CLANFALL_ITCH_ZIP.
dist/ itself is never the destination — that folder can be wiped by the next build.
"""

from __future__ import annotations

import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
DEFAULT_OUT = ROOT.parent / "release" / "clanfall-itch.zip"


def main() -> int:
    if not (DIST / "index.html").is_file():
        print(f"error: {DIST / 'index.html'} is missing; run npm run build first", file=sys.stderr)
        return 1
    out = Path(os.environ.get("CLANFALL_ITCH_ZIP") or DEFAULT_OUT).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()
    count = 0
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(DIST.rglob("*")):
            if not path.is_file():
                continue
            zf.write(path, path.relative_to(DIST).as_posix())
            count += 1
    size = out.stat().st_size
    print(f"wrote {out} ({count} files, {size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
