# artkit: LLM art pipeline (SPEC §13)

Needs Python 3.10+, `pip install -r tools/art/requirements.txt` (Pillow, google-genai, python-dotenv).

**Runtime game never calls Gemini.** Generation is offline, into `art/<id>/inbox/`, then processed locally.

## When to run (episode creation)

After an episode validates and is (or will be) approved:

1. If `art/<id>/out/manifest.json` is missing, or prompts changed, or cast was added → run the art steps below.
2. Until art is approved, the game uses procedural portraits (SPEC §12.3 / §12.8). That still must show
   **named** companion faces on the roster for the whole episode; fallen/turned/trust status updates only
   *after* the events fire — never as spoilers.

## Per episode

1. Run the art-direction prompt (`pipeline/prompts/art-direction.md`) on the approved episode with an LLM.
   Save as `art/<id>/direction.json`. Read it: geography right, no real names, no violence shown?
2. `python tools/art/artkit.py plan <id>` writes `art/<id>/prompts/00-index.md` and one file per image.
3. **Generate images (Nano Banana API)** — preferred:
   ```bash
   # Repo-root .env must contain GEMINI_API_KEY=...
   python tools/art/artkit.py generate <id>
   ```
   This calls Gemini Nano Banana (`gemini-nano-banana-2.1`, fallback `gemini-2.5-flash-image`), attaches
   refs listed in each prompt, writes `art/<id>/inbox/<name>.png`.

   **Smoke test** (3 sample images, no episode required):
   ```bash
   python tools/art/nano_banana_smoke.py
   # → art/_scratch/nano-banana/*.png  (gitignored)
   ```

   **Manual fallback:** paste each prompt (+ refs from `art/refs/`) into Gemini/Midjourney by hand; save into
   `art/<id>/inbox/`. Portrait sheets must be on flat magenta with gaps between figures.
4. `python tools/art/artkit.py status <id>` shows what is still missing.
5. `python tools/art/artkit.py process <id>`, then open `art/<id>/out/review.html`. Regenerate any image you
   dislike (only that one) and process again.
6. `python tools/art/artkit.py approve <id> --reviewer YOURNAME`.

Do the same once with id `shared` (role portraits cats/dogs, four collapse scenes, four meter icons).
About 7 images per episode, 11 for shared. Companion sheets must yield **alive / fallen / turned** variants
so the in-game roster can update status after the fact without changing who the face is.

## Model notes

- Prefer `models.generate_content` with IMAGE modality; `client.interactions` is experimental.
- Override model: `CLANFALL_IMAGE_MODEL=gemini-2.5-flash-image`.
- Never commit `.env` or `art/_scratch/`.

## What the checks mean

FAIL blocks approval. WARN needs a look. Thresholds in `art/checks.json` are untuned; calibrate after the
first real batch. Checks cannot see text in the image, wrong geography, gore or real-world imagery: you must look.

## One-click run (Windows)
Double-click `tools/art/run-art.cmd`. For `island-standoff`, `long-frost` and `shared` it runs `generate` then `process`
and logs everything to `art/run-art.log` (no key is logged). Then open `art/<id>/out/review.html` for each, and
`python tools/art/artkit.py approve <id> --reviewer stan` when you are happy. Total 40 images (SPEC §13.5 cap).
`generate` flags: `--only ID...` (re-do specific images), `--force`, `--max-images N`, `--dry-run`.
A scene that comes back off 16:9 is retried up to 3 times; `process` FAILS any that still are.
Portraits are one per call (48×48 after processing). A full-body pose is cropped to head and shoulders with a warning.

## Admin panel (local)
Double-click `tools\art\admin.cmd` (or `python tools/art/admin.py`) and open http://127.0.0.1:8787. It lists every episode, shows
raw model output next to the processed in-game image (portraits at actual size, ×6, and the fallen/turned variants),
lets you regenerate one image, edit `direction.json` (then re-plans), run plan / generate / process, and approve.
It only runs `artkit.py`, binds to 127.0.0.1 and needs a per-run token for every action. Never deploy it with the game.
