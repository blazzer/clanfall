import {
  MAX_NAME,
  MAX_PICTURES,
  PALETTE,
  PALETTE_CHARS,
  SIZE,
  TRANSPARENT,
  assignPicture,
  assignmentsOf,
  blankRows,
  cleanName,
  colorAt,
  deletePicture,
  describeKey,
  floodFill,
  isBlank,
  newId,
  savePicture,
  setPixel,
  unassign,
  type ArtStore,
  type Picture,
} from "./pixel-art";

export type StudioCharacter = { key: string; label: string };
export type StudioStory = { id: string; title: string; characters: StudioCharacter[] };

export type StudioCtx = {
  root: HTMLElement;
  stories: StudioStory[];
  load: () => ArtStore;
  save: (s: ArtStore) => boolean;
  /** Called when the player leaves the studio. */
  close: () => void;
  /** Asks a yes/no question in a modal. Resolves true only on an explicit yes. */
  confirm: (title: string, body: string, yes: string) => Promise<boolean>;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const picCache = new Map<string, string>();
/** A PNG data URL of a picture, scaled up with hard pixel edges. Cached. */
export function pictureDataUrl(p: Picture, scale = 4): string {
  const key = `${scale}:${p.rows.join("")}`;
  const hit = picCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = SIZE * scale;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const col = colorAt(p.rows, x, y);
      if (!col) continue;
      g.fillStyle = col;
      g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  const url = c.toDataURL("image/png");
  if (picCache.size > 200) picCache.clear();
  picCache.set(key, url);
  return url;
}

type Tool = "pencil" | "fill" | "erase";

/** The pixel-art studio: a picture list, a 32×32 editor with a fixed palette, and assigning pictures to characters. */
export function mountStudio(ctx: StudioCtx): void {
  let store = ctx.load();
  let selected: string | null = store.pictures[0]?.id ?? null;
  // Editor state
  let draft: Picture = blank();
  let tool: Tool = "pencil";
  let color = "0";
  let mirror = true;
  let undo: string[][] = [];
  let msg = "";
  let dirty = false;

  function blank(): Picture {
    return { id: newId(), name: "", rows: blankRows(), created: new Date().toISOString() };
  }
  const isSaved = (id: string) => store.pictures.some((p) => p.id === id);
  const stories = ctx.stories;
  const titleOf = (id: string) => stories.find((s) => s.id === id)?.title ?? id;
  const nameOf = (epId: string, charKey: string) => stories.find((s) => s.id === epId)?.characters.find((c) => c.key === charKey)?.label ?? charKey;

  function open(id: string | null): void {
    selected = id;
    const p = id ? store.pictures.find((x) => x.id === id) : null;
    draft = p ? { ...p, rows: [...p.rows] } : blank();
    undo = [];
    dirty = false;
    msg = "";
    paint();
  }

  function paint(): void {
    const saved = isSaved(draft.id);
    const uses = saved ? assignmentsOf(store, draft.id) : [];
    ctx.root.innerHTML = `<div class="screen desktop-only studio">
      <h1>Art studio</h1>
      <p class="hint">Draw a ${SIZE}×${SIZE} picture, then use it for a character. Your pictures stay in this browser, and they are part of your backup file.</p>
      <div class="studio-body">
        <aside class="studio-list">
          <button data-new="1" ${store.pictures.length >= MAX_PICTURES ? "disabled" : ""}>+ New picture</button>
          <p class="hint">${store.pictures.length} of ${MAX_PICTURES}</p>
          <div class="studio-pics">${store.pictures
            .map(
              (p) => `<button class="studio-pic ${p.id === draft.id ? "on" : ""}" data-open="${p.id}" title="${esc(p.name)}">
              <img alt="" src="${pictureDataUrl(p, 2)}" width="64" height="64"><span>${esc(p.name)}</span>${assignmentsOf(store, p.id).length ? `<em>in use</em>` : ""}</button>`,
            )
            .join("")}</div>
        </aside>
        <section class="studio-edit">
          <div class="studio-tools">
            <button class="${tool === "pencil" ? "on" : "secondary"} small" data-tool="pencil">Pencil</button>
            <button class="${tool === "fill" ? "on" : "secondary"} small" data-tool="fill">Fill</button>
            <button class="${tool === "erase" ? "on" : "secondary"} small" data-tool="erase">Eraser</button>
            <button class="${mirror ? "on" : "secondary"} small" data-mirror="1" title="Draw both sides at once">Mirror ${mirror ? "on" : "off"}</button>
            <button class="secondary small" data-undo="1" ${undo.length ? "" : "disabled"}>Undo</button>
            <button class="secondary small" data-clear="1">Clear</button>
          </div>
          <div class="studio-palette" role="radiogroup" aria-label="Colours">${[...PALETTE_CHARS]
            .map((ch, i) => `<button class="swatch ${color === ch && tool !== "erase" ? "on" : ""}" data-color="${ch}" style="background:${PALETTE[i]}" aria-label="Colour ${i + 1}"></button>`)
            .join("")}</div>
          <canvas id="studio-canvas" width="${SIZE * 12}" height="${SIZE * 12}"></canvas>
          <div class="studio-save">
            <label>Name <input id="studio-name" maxlength="${MAX_NAME}" value="${esc(draft.name)}" placeholder="My cat"></label>
            <button data-save="1">Save picture</button>
            <button class="secondary" data-close="1">Back to the game</button>
          </div>
          <p class="studio-msg" role="status" aria-live="polite">${esc(msg)}</p>
        </section>
        <aside class="studio-use">
          <h2>Use it</h2>
          ${
            saved
              ? `<div class="studio-assign">
                  <label>Story <select id="assign-story">${stories
                    .map((s) => `<option value="${s.id}">${esc(s.title)}</option>`)
                    .join("")}<option value="*">Every story (you only)</option></select></label>
                  <label>Character <select id="assign-char"></select></label>
                  <button data-assign="1">Use this picture</button>
                </div>
                <h3>Where it is used</h3>
                ${
                  uses.length
                    ? `<ul class="studio-uses">${uses
                        .map((k) => `<li>${esc(describeKey(k, titleOf, nameOf))} <button class="secondary small" data-unassign="${esc(k)}">Stop using</button></li>`)
                        .join("")}</ul><p class="hint">"Stop using" keeps the picture here.</p>`
                    : `<p class="hint">Not used yet.</p>`
                }
                <h3>Delete</h3>
                <button class="secondary danger" data-delete="1">Delete this picture…</button>`
              : `<p class="hint">Save the picture first, then you can use it for a character.</p>`
          }
        </aside>
      </div>
    </div>`;
    bind();
    drawCanvas();
    fillCharSelect();
  }

  function fillCharSelect(): void {
    const s = ctx.root.querySelector<HTMLSelectElement>("#assign-story");
    const c = ctx.root.querySelector<HTMLSelectElement>("#assign-char");
    if (!s || !c) return;
    const fill = () => {
      const list = s.value === "*" ? [{ key: "you", label: "You" }] : stories.find((x) => x.id === s.value)?.characters ?? [];
      c.innerHTML = list.map((ch) => `<option value="${esc(ch.key)}">${esc(ch.label)}</option>`).join("");
    };
    s.onchange = fill;
    fill();
  }

  function drawCanvas(): void {
    const cv = ctx.root.querySelector<HTMLCanvasElement>("#studio-canvas");
    if (!cv) return;
    const g = cv.getContext("2d")!;
    const cell = cv.width / SIZE;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const col = colorAt(draft.rows, x, y);
        g.fillStyle = col ?? ((x + y) % 2 ? "#2a3150" : "#232a45");
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    g.strokeStyle = "rgba(255,255,255,0.08)";
    for (let i = 0; i <= SIZE; i++) {
      g.beginPath();
      g.moveTo(i * cell, 0);
      g.lineTo(i * cell, cv.height);
      g.moveTo(0, i * cell);
      g.lineTo(cv.width, i * cell);
      g.stroke();
    }
  }

  function apply(x: number, y: number, first: boolean): void {
    const ch = tool === "erase" ? TRANSPARENT : color;
    let rows = draft.rows;
    if (first) undo = [...undo.slice(-29), draft.rows];
    if (tool === "fill") {
      rows = floodFill(rows, x, y, ch);
    } else {
      rows = setPixel(rows, x, y, ch);
      if (mirror) rows = setPixel(rows, SIZE - 1 - x, y, ch);
    }
    if (rows !== draft.rows) {
      draft = { ...draft, rows };
      dirty = true;
      drawCanvas();
    }
  }

  function bind(): void {
    const root = ctx.root;
    const cv = root.querySelector<HTMLCanvasElement>("#studio-canvas")!;
    const at = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      return [Math.floor(((e.clientX - r.left) / r.width) * SIZE), Math.floor(((e.clientY - r.top) / r.height) * SIZE)];
    };
    let drawing = false;
    cv.onpointerdown = (e) => {
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      drawing = true;
      apply(...at(e), true);
      if (tool === "fill") drawing = false;
    };
    cv.onpointermove = (e) => {
      if (drawing) apply(...at(e), false);
    };
    const stop = () => {
      drawing = false;
    };
    cv.onpointerup = stop;
    cv.onpointercancel = stop;

    root.querySelectorAll<HTMLButtonElement>("[data-color]").forEach((b) => {
      b.onclick = () => {
        color = b.dataset.color!;
        if (tool === "erase") tool = "pencil";
        rememberAndPaint();
      };
    });
    root.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((b) => {
      b.onclick = () => {
        tool = b.dataset.tool as Tool;
        rememberAndPaint();
      };
    });
    root.querySelector<HTMLButtonElement>("[data-mirror]")!.onclick = () => {
      mirror = !mirror;
      rememberAndPaint();
    };
    root.querySelector<HTMLButtonElement>("[data-undo]")!.onclick = () => {
      const prev = undo.pop();
      if (prev) {
        draft = { ...draft, rows: prev };
        rememberAndPaint();
      }
    };
    root.querySelector<HTMLButtonElement>("[data-clear]")!.onclick = () => {
      if (isBlank(draft.rows)) return;
      undo = [...undo.slice(-29), draft.rows];
      draft = { ...draft, rows: blankRows() };
      dirty = true;
      rememberAndPaint();
    };
    root.querySelector<HTMLButtonElement>("[data-new]")!.onclick = () => open(null);
    root.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((b) => (b.onclick = () => open(b.dataset.open!)));
    root.querySelector<HTMLButtonElement>("[data-close]")!.onclick = async () => {
      if (dirty && !(await ctx.confirm("Leave without saving?", "This picture has changes that are not saved.", "Leave anyway"))) return;
      ctx.close();
    };
    root.querySelector<HTMLButtonElement>("[data-save]")!.onclick = () => {
      const name = cleanName(root.querySelector<HTMLInputElement>("#studio-name")!.value);
      if (!name) {
        msg = "Give your picture a name first.";
        paint();
        return;
      }
      if (isBlank(draft.rows)) {
        msg = "Draw something first.";
        paint();
        return;
      }
      const r = savePicture(store, { ...draft, name });
      if (!r.ok) {
        msg = `You can keep ${MAX_PICTURES} pictures. Delete one to make room.`;
        paint();
        return;
      }
      if (!ctx.save(r.store)) {
        msg = "Could not save (the browser storage is full or blocked).";
        paint();
        return;
      }
      store = r.store;
      selected = draft.id;
      draft = { ...draft, name };
      dirty = false;
      msg = "Saved.";
      paint();
    };
    const assignBtn = root.querySelector<HTMLButtonElement>("[data-assign]");
    if (assignBtn) {
      assignBtn.onclick = () => {
        const story = root.querySelector<HTMLSelectElement>("#assign-story")!.value;
        const ch = root.querySelector<HTMLSelectElement>("#assign-char")!.value;
        const next = assignPicture(store, `${story}:${ch}`, draft.id);
        if (next !== store && ctx.save(next)) {
          store = next;
          msg = "Done. The character now looks like this in the game.";
        } else msg = "Could not use the picture there.";
        paint();
      };
    }
    root.querySelectorAll<HTMLButtonElement>("[data-unassign]").forEach((b) => {
      b.onclick = () => {
        const next = unassign(store, b.dataset.unassign!);
        if (ctx.save(next)) store = next;
        msg = "Stopped using it. The picture is still here.";
        paint();
      };
    });
    const del = root.querySelector<HTMLButtonElement>("[data-delete]");
    if (del) {
      del.onclick = async () => {
        const n = assignmentsOf(store, draft.id).length;
        const ok = await ctx.confirm(
          `Delete "${draft.name}"?`,
          `This erases the picture for good${n ? ` and stops using it for ${n} character${n === 1 ? "" : "s"}` : ""}. You cannot undo this (unless you have a backup file).`,
          "Yes, delete it",
        );
        if (!ok) return;
        const next = deletePicture(store, draft.id);
        if (ctx.save(next)) store = next;
        selected = store.pictures[0]?.id ?? null;
        open(selected);
        msg = "Deleted.";
        paint();
      };
    }
  }

  /** Repaint the page but keep the name being typed. */
  function rememberAndPaint(): void {
    const input = ctx.root.querySelector<HTMLInputElement>("#studio-name");
    if (input) draft = { ...draft, name: input.value };
    paint();
  }

  open(selected);
}
