"""Smoke-test Gemini Nano Banana image generation for Clanfall.

Loads GEMINI_API_KEY from repo-root .env (never printed).
Writes 2–3 sample images under art/_scratch/nano-banana/.

Usage:
  python tools/art/nano_banana_smoke.py
"""

from __future__ import annotations

import base64
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art" / "_scratch" / "nano-banana"
STYLE = (ROOT / "art" / "style-block.md").read_text(encoding="utf-8").strip()
PALETTE_REF = ROOT / "art" / "refs" / "palette-swatch.png"
DEN_REF = ROOT / "art" / "refs" / "den.png"

# Prefer Nano Banana 2.1; fall back to Flash Image if the account lacks the new id.
PRIMARY_MODEL = os.environ.get("CLANFALL_IMAGE_MODEL", "gemini-nano-banana-2.1")
FALLBACK_MODEL = "gemini-2.5-flash-image"

NEGATIVE = (
    "No text, letters, numbers, logos, watermarks, signatures. "
    "No blood, gore, weapons, missiles, real flags, photorealism, smooth vector art, anime eyes, "
    "humanoid animals, or clothing."
)

JOBS = [
    {
        "name": "01-den-stage",
        "aspect": "16:9",
        "prompt": f"""{STYLE}

Interior of a stone-block cave den, straight-on like a stage. Small campfire left-centre,
woven grass banner with a simple blue paw mark on the back wall, pale Moon Stone on a rock ledge
right. Cave mouth behind shows a sliver of night sea. Lower third calm and empty for a speaker
portrait. Night navy and firelight palette.

{NEGATIVE}""",
        "refs": [PALETTE_REF, DEN_REF],
    },
    {
        "name": "02-scout-portrait",
        "aspect": "1:1",
        "prompt": f"""{STYLE}

Single feral cat portrait, three-quarter view facing right, sitting, chest up, plain dark
background, strong silhouette. Lean grey tabby scout: ears up, a leaf stuck in fur, blue clay
clan stripe on the shoulder. Readable at thumbnail size.

{NEGATIVE}""",
        "refs": [PALETTE_REF],
    },
    {
        "name": "03-ridge-key-art",
        "aspect": "16:9",
        "prompt": f"""{STYLE}

Moonlit night over a dark river. Left: grassy hill with a stone camp mouth glowing with firelight;
three small cat silhouettes on the ridge. Right across the water: a tall rocky ridge with a pile
of huge round boulders on the crest, purple-marked cat silhouettes beside them. Full moon high
between the two, stepped reflection on the water. Upper-left third darker and empty for a title.
Tension and stillness. No real-world places.

{NEGATIVE}""",
        "refs": [PALETTE_REF],
    },
]


def load_client() -> genai.Client:
    load_dotenv(ROOT / ".env")
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        sys.exit("GEMINI_API_KEY missing. Put it in the repo-root .env file.")
    return genai.Client(api_key=key)


def save_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    # Verify it opens as an image
    Image.open(path).verify()
    print(f"  wrote {path.relative_to(ROOT)} ({len(data)} bytes)")


def extract_images_from_generate_content(response) -> list[bytes]:
    out: list[bytes] = []
    for cand in response.candidates or []:
        content = cand.content
        if not content or not content.parts:
            continue
        for part in content.parts:
            inline = getattr(part, "inline_data", None)
            if inline and inline.data:
                raw = inline.data
                if isinstance(raw, str):
                    raw = base64.b64decode(raw)
                out.append(raw)
    return out


def generate_via_interactions(client: genai.Client, model: str, job: dict) -> bytes | None:
    """Nano Banana docs path: client.interactions.create."""
    parts: list[dict] = [{"type": "text", "text": job["prompt"]}]
    for ref in job.get("refs") or []:
        if ref and Path(ref).exists():
            parts.append(
                {
                    "type": "image",
                    "data": base64.b64encode(Path(ref).read_bytes()).decode("utf-8"),
                    "mime_type": "image/png",
                }
            )
    interaction = client.interactions.create(
        model=model,
        input=parts,
        response_format={
            "type": "image",
            "mime_type": "image/png",
            "aspect_ratio": job["aspect"],
            "image_size": "1K",
        },
    )
    img = getattr(interaction, "output_image", None)
    if not img or not getattr(img, "data", None):
        return None
    data = img.data
    if isinstance(data, str):
        data = base64.b64decode(data)
    return data


def generate_via_content(client: genai.Client, model: str, job: dict) -> bytes | None:
    """Fallback: models.generate_content with IMAGE modality."""
    contents: list = [job["prompt"]]
    for ref in job.get("refs") or []:
        if ref and Path(ref).exists():
            contents.append(Image.open(ref))
    response = client.models.generate_content(
        model=model,
        contents=contents,
        config=types.GenerateContentConfig(
            response_modalities=["TEXT", "IMAGE"],
        ),
    )
    images = extract_images_from_generate_content(response)
    return images[0] if images else None


def generate_one(client: genai.Client, job: dict) -> Path:
    out_path = OUT / f"{job['name']}.png"
    errors: list[str] = []
    for model in (PRIMARY_MODEL, FALLBACK_MODEL):
        for fn_name, fn in (
            ("interactions", generate_via_interactions),
            ("generate_content", generate_via_content),
        ):
            try:
                print(f"  trying {model} via {fn_name}…")
                data = fn(client, model, job)
                if data:
                    save_bytes(out_path, data)
                    return out_path
                errors.append(f"{model}/{fn_name}: no image in response")
            except Exception as e:  # noqa: BLE001 — smoke test: show all failures
                errors.append(f"{model}/{fn_name}: {type(e).__name__}: {e}")
    raise RuntimeError("All attempts failed:\n  - " + "\n  - ".join(errors))


def main() -> None:
    print(f"Clanfall Nano Banana smoke → {OUT.relative_to(ROOT)}")
    client = load_client()
    OUT.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for job in JOBS:
        print(f"\n[{job['name']}] aspect={job['aspect']}")
        written.append(generate_one(client, job))
    print("\nDone:")
    for p in written:
        print(f"  {p}")


if __name__ == "__main__":
    main()
