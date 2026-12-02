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
  quantizeRgba,
  isBlank,
  newId,
  savePicture,
  setPixel,
  unassign,
  type ArtStore,
  type Picture,
} from "./pixel-art";
import {
  COLOR_CHOICES,
  IMAGE_SIDES,
  MAX_IMAGES,
  MAX_IMAGE_CHARS,
  assignImage,
  deleteImage,
  imageAssignmentsOf,
  newImageId,
  renameImage,
  saveImage,
  unassignImage,
  type ImageStore,
  type ImportedImage,
} from "./image-art";
import { decodeFile, downloadBlob, dataUrlToBlob, encodeCanvas, gifToPngBlob, renderCrop, type Decoded, type Encoded, type ImportOptions } from "./image-import";
import { encodeGif, quantize } from "./gif";

export type StudioCharacter = { key: string; label: string };
export type StudioStory = { id: string; title: string; characters: StudioCharacter[] };

export type BuiltinArt = { key: string; label: string; url: string };

/** Loads a built-in portrait and shrinks it to the 32x32 palette grid. */
export function imageToRows(url: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = SIZE;
      const g = c.getContext("2d")!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      const k = Math.min(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      g.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
      try {
        resolve(quantizeRgba(g.getImageData(0, 0, SIZE, SIZE).data));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = url;
  });
}

export type StudioCtx = {
  root: HTMLElement;
  stories: StudioStory[];
  load: () => ArtStore;
  save: (s: ArtStore) => boolean;
  /** Imported (read-only) pictures: their own store and cap. */
  loadImages: () => ImageStore;
  saveImages: (s: ImageStore) => boolean;
  /** The built-in (generated) art of a story's characters, to start a picture from. */
  builtins: (storyId: string) => Promise<BuiltinArt[]>;
  /** Called after any change to pictures or assignments, so the game can repaint right away. */
  changed?: () => void;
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
  const n = p.rows.length;
  c.width = c.height = n * scale;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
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
  let imgs = ctx.loadImages();
  /** "pic" = the pixel editor; "img" = an imported, read-only picture. */
  let view: "pic" | "img" = "pic";
  let selectedImg: string | null = null;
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

  /** Left column: editable pixel pictures, then imported (read-only) pictures. */
  function listHtml(): string {
    return `<aside class="studio-list">
          <button data-new="1" ${store.pictures.length >= MAX_PICTURES ? "disabled" : ""}>+ New picture</button>
          <p class="hint">Drawn: ${store.pictures.length} of ${MAX_PICTURES}</p>
          <div class="studio-pics">${store.pictures
            .map(
              (p) => `<button class="studio-pic ${view === "pic" && p.id === draft.id ? "on" : ""}" data-open="${p.id}" title="${esc(p.name)}">
              <img alt="" src="${pictureDataUrl(p, Math.max(1, Math.round(64 / p.rows.length)))}" width="64" height="64"><span>${esc(p.name)}</span>${assignmentsOf(store, p.id).length ? `<em>in use</em>` : ""}</button>`,
            )
            .join("")}</div>
          <button class="secondary" data-import="1" ${imgs.images.length >= MAX_IMAGES ? "disabled" : ""}>+ Import an image</button>
          <p class="hint">Imported: ${imgs.images.length} of ${MAX_IMAGES} (these cannot be edited)</p>
          <div class="studio-pics">${imgs.images
            .map(
              (p) => `<button class="studio-pic ${view === "img" && p.id === selectedImg ? "on" : ""}" data-open-img="${p.id}" title="${esc(p.name)}">
              <img alt="" src="${p.url}" width="64" height="64"><span>${esc(p.name)}</span>${imageAssignmentsOf(imgs, p.id).length ? `<em>in use</em>` : ""}</button>`,
            )
            .join("")}</div>
        </aside>`;
  }

  function bindList(): void {
    const r = ctx.root;
    r.querySelector<HTMLButtonElement>("[data-new]")!.onclick = () => chooseStart();
    r.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((b) => (b.onclick = () => open(b.dataset.open!)));
    r.querySelector<HTMLButtonElement>("[data-import]")!.onclick = () => pickFile();
    r.querySelectorAll<HTMLButtonElement>("[data-open-img]").forEach(
      (b) =>
        (b.onclick = () => {
          view = "img";
          selectedImg = b.dataset.openImg!;
          msg = "";
          paintImage();
        }),
    );
  }

  function paint(): void {
    view = "pic";
    const n = draft.rows.length;
    const saved = isSaved(draft.id);
    const uses = saved ? assignmentsOf(store, draft.id) : [];
    ctx.root.innerHTML = `<div class="screen desktop-only studio">
      <div class="studio-top"><h1>Art studio</h1>${okButton()}</div>
      <p class="hint">Draw a ${n}×${n} picture, or import one you drew elsewhere. Pictures stay in this browser and are part of your backup file.</p>
      <div class="studio-body">
        ${listHtml()}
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
          <canvas id="studio-canvas" width="${n * cellPx(n)}" height="${n * cellPx(n)}"></canvas>
          <div class="studio-save">
            <label>Name <input id="studio-name" maxlength="${MAX_NAME}" value="${esc(draft.name)}" placeholder="My cat"></label>
            <button data-save="1">Save picture</button>
            <button class="secondary" data-export="png" ${isBlank(draft.rows) ? "disabled" : ""}>Download PNG</button>
            <button class="secondary" data-export="gif" ${isBlank(draft.rows) ? "disabled" : ""}>Download GIF</button>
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
                  ${draft.from ? `<p class="hint">Based on ${esc(nameOf(draft.from.ep, draft.from.key))} (${esc(titleOf(draft.from.ep))}), so that is the default.</p>` : ""}
                </div>
                <h3>Where it is used</h3>
                ${
                  uses.length
                    ? `<ul class="studio-uses">${uses
                        .map((k) => `<li>${esc(describeKey(k, titleOf, nameOf))}${replacedNote(k)} <button class="secondary small" data-unassign="${esc(k)}">Stop using</button></li>`)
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
    bindList();
    bind();
    drawCanvas();
    fillCharSelect();
  }

  /** Big, blue and at the top, so leaving the studio is never hard to find. */
  const okButton = () => `<button class="studio-ok" data-ok="1">OK</button>`;

  const cellPx = (n: number) => (n > 40 ? 10 : 12);

  /** Which built-in character an assignment replaces (it is the character the picture is assigned to). */
  const replacedNote = (k: string): string => {
    const i = k.indexOf(":");
    const ep = k.slice(0, i);
    return ep === "*" ? "" : ` <em class="hint">(replaces the original ${esc(nameOf(ep, k.slice(i + 1)))})</em>`;
  };

  function fillCharSelect(useFrom = true): void {
    const s = ctx.root.querySelector<HTMLSelectElement>("#assign-story");
    const c = ctx.root.querySelector<HTMLSelectElement>("#assign-char");
    if (!s || !c) return;
    const fill = () => {
      const list = s.value === "*" ? [{ key: "you", label: "You" }] : stories.find((x) => x.id === s.value)?.characters ?? [];
      c.innerHTML = list.map((ch) => `<option value="${esc(ch.key)}">${esc(ch.label)}</option>`).join("");
    };
    s.onchange = fill;
    const from = useFrom ? draft.from : undefined;
    if (from && stories.some((x) => x.id === from.ep)) s.value = from.ep;
    fill();
    if (from && s.value === from.ep && [...c.options].some((o) => o.value === from.key)) c.value = from.key;
  }

  function drawCanvas(): void {
    const cv = ctx.root.querySelector<HTMLCanvasElement>("#studio-canvas");
    if (!cv) return;
    const g = cv.getContext("2d")!;
    const n = draft.rows.length;
    const cell = cv.width / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const col = colorAt(draft.rows, x, y);
        g.fillStyle = col ?? ((x + y) % 2 ? "#2a3150" : "#232a45");
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    g.strokeStyle = "rgba(255,255,255,0.08)";
    for (let i = 0; i <= n; i++) {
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
      if (mirror) rows = setPixel(rows, draft.rows.length - 1 - x, y, ch);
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
      const n = draft.rows.length;
      return [Math.floor(((e.clientX - r.left) / r.width) * n), Math.floor(((e.clientY - r.top) / r.height) * n)];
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
      draft = { ...draft, rows: blankRows(draft.rows.length) };
      dirty = true;
      rememberAndPaint();
    };
    root.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = async () => {
      if (dirty && !(await ctx.confirm("Leave without saving?", "This picture has changes that are not saved.", "Leave anyway"))) return;
      ctx.close();
    };
    root.querySelectorAll<HTMLButtonElement>("[data-export]").forEach((b) => (b.onclick = () => void exportDraft(b.dataset.export as "png" | "gif")));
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
      ctx.changed?.();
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
        const key = `${story}:${ch}`;
        const next = assignPicture(store, key, draft.id);
        if (next !== store && ctx.save(next)) {
          store = next;
          if (key in imgs.assign) {
            const cleared = unassignImage(imgs, key);
            if (ctx.saveImages(cleared)) imgs = cleared;
          }
          ctx.changed?.();
          msg = "Done. The character now looks like this in the game.";
        } else msg = "Could not use the picture there.";
        paint();
      };
    }
    root.querySelectorAll<HTMLButtonElement>("[data-unassign]").forEach((b) => {
      b.onclick = () => {
        const next = unassign(store, b.dataset.unassign!);
        if (ctx.save(next)) {
          store = next;
          ctx.changed?.();
        }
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
        if (ctx.save(next)) {
          store = next;
          ctx.changed?.();
        }
        selected = store.pictures[0]?.id ?? null;
        open(selected);
        msg = "Deleted.";
        paint();
      };
    }
  }

  /** "New picture": start from scratch or from a built-in character. */
  function chooseStart(): void {
    const first = stories[0]?.id ?? "";
    ctx.root.innerHTML = `<div class="screen desktop-only studio">
      <h1>New picture</h1>
      <div class="studio-start">
        <button data-scratch="1">From scratch</button>
        <span class="hint">or start from a character already in the game:</span>
        <label>Story <select id="start-story">${stories.map((x) => `<option value="${x.id}" ${x.id === first ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>
      </div>
      <div class="studio-builtins" id="builtins"><p class="hint">Loading…</p></div>
      <p class="studio-msg" role="status" aria-live="polite" id="start-msg"></p>
      <div class="actions"><button class="secondary" data-cancel-start="1">Cancel</button></div>
    </div>`;
    const grid = ctx.root.querySelector<HTMLElement>("#builtins")!;
    const sel = ctx.root.querySelector<HTMLSelectElement>("#start-story")!;
    const fill = async () => {
      grid.innerHTML = `<p class="hint">Loading…</p>`;
      const list = await ctx.builtins(sel.value).catch(() => []);
      grid.innerHTML = list.length
        ? list
            .map((b) => `<button class="studio-pic" data-from="${esc(b.key)}" title="${esc(b.label)}"><img alt="" src="${esc(b.url)}" width="64" height="64"><span>${esc(b.label)}</span></button>`)
            .join("")
        : `<p class="hint">This story has no built-in pictures to start from.</p>`;
      grid.querySelectorAll<HTMLButtonElement>("[data-from]").forEach((b) => {
        b.onclick = async () => {
          const item = list.find((x) => x.key === b.dataset.from)!;
          try {
            const rows = await imageToRows(item.url);
            draft = { ...blank(), name: item.label, rows, from: { ep: sel.value, key: item.key } };
            selected = null;
            undo = [];
            dirty = true;
            msg = `Started from ${item.label}. Save it, then it can replace ${item.label} in the game.`;
            paint();
          } catch {
            ctx.root.querySelector<HTMLElement>("#start-msg")!.textContent = "Could not use that picture.";
          }
        };
      });
    };
    sel.onchange = () => void fill();
    void fill();
    ctx.root.querySelector<HTMLButtonElement>("[data-scratch]")!.onclick = () => open(null);
    ctx.root.querySelector<HTMLButtonElement>("[data-cancel-start]")!.onclick = () => open(selected);
  }

  /** Repaint the page but keep the name being typed. */
  function rememberAndPaint(): void {
    const input = ctx.root.querySelector<HTMLInputElement>("#studio-name");
    if (input) draft = { ...draft, name: input.value };
    paint();
  }


  const fileName = (name: string, ext: string) => `${(name || "picture").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "picture"}.${ext}`;

  /** Downloads the picture being drawn, scaled up with hard edges (8x). */
  async function exportDraft(kind: "png" | "gif"): Promise<void> {
    const scale = 8;
    const name = cleanName(ctx.root.querySelector<HTMLInputElement>("#studio-name")?.value ?? draft.name) || "picture";
    if (kind === "png") {
      downloadBlob(dataUrlToBlob(pictureDataUrl(draft, scale)), fileName(name, "png"));
      return;
    }
    const n = draft.rows.length * scale;
    const rgba = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const col = colorAt(draft.rows, Math.floor(x / scale), Math.floor(y / scale));
        if (!col) continue;
        const i = (y * n + x) * 4;
        rgba[i] = parseInt(col.slice(1, 3), 16);
        rgba[i + 1] = parseInt(col.slice(3, 5), 16);
        rgba[i + 2] = parseInt(col.slice(5, 7), 16);
        rgba[i + 3] = 255;
      }
    downloadBlob(new Blob([encodeGif(quantize(rgba, n, n, 256), n, n)], { type: "image/gif" }), fileName(name, "gif"));
  }

  // ---- Imported (read-only) pictures ----

  function pickFile(): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/gif,image/png,image/jpeg,image/webp";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        cropScreen(await decodeFile(f));
      } catch (e) {
        msg = e instanceof Error ? e.message : "That picture could not be read.";
        if (view === "img") paintImage();
        else paint();
      }
    };
    input.click();
  }

  /** Crop, size and colour choices for a picture being imported, with a live preview of exactly what will be kept. */
  function cropScreen(src: Decoded): void {
    const o: ImportOptions = { side: 384, colors: 256, zoom: 1, cx: 0.5, cy: 0.5, clearWhite: true };
    let enc: Encoded | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    ctx.root.innerHTML = `<div class="screen desktop-only studio">
      <h1>Import an image</h1>
      <p class="hint">${src.w}×${src.h} picture. Drag the preview to move it, use zoom to choose the part to keep. The game shows it at most 144 pixels wide, so a smaller size is fine.</p>
      <div class="studio-import">
        <div class="import-preview"><img id="imp-img" alt="Preview" width="320" height="320"></div>
        <div class="import-opts">
          <label>Zoom <input id="imp-zoom" type="range" min="1" max="6" step="0.05" value="1"></label>
          <label>Size <select id="imp-side">${IMAGE_SIDES.map((v) => `<option value="${v}" ${v === o.side ? "selected" : ""}>${v}×${v}</option>`).join("")}</select></label>
          <label>Colours <select id="imp-colors">${COLOR_CHOICES.map((v) => `<option value="${v}">${v}</option>`).join("")}</select></label>
          <label class="check"><input id="imp-white" type="checkbox" checked> Make the white background see-through</label>
          <label>Name <input id="imp-name" maxlength="${MAX_NAME}" value="${esc(cleanName(src.name))}" placeholder="My cat"></label>
          <p class="hint" id="imp-info"></p>
          <div class="studio-save"><button data-imp-save="1">Save picture</button><button class="secondary" data-imp-cancel="1">Cancel</button></div>
          <p class="studio-msg" role="status" aria-live="polite" id="imp-msg"></p>
        </div>
      </div>
    </div>`;
    const r = ctx.root;
    const img = r.querySelector<HTMLImageElement>("#imp-img")!;
    const info = r.querySelector<HTMLElement>("#imp-info")!;
    const m = r.querySelector<HTMLElement>("#imp-msg")!;
    const refresh = () => {
      enc = encodeCanvas(renderCrop(src, o), o);
      img.src = enc.url;
      const ok = enc.url.length <= MAX_IMAGE_CHARS;
      info.textContent = `${enc.colors} colours, about ${Math.round(enc.bytes / 1024)} KB.${ok ? "" : " Too big to keep: choose fewer colours or a smaller size."}`;
    };
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 120);
    };
    r.querySelector<HTMLInputElement>("#imp-zoom")!.oninput = (e) => {
      o.zoom = Number((e.target as HTMLInputElement).value);
      later();
    };
    r.querySelector<HTMLSelectElement>("#imp-side")!.onchange = (e) => {
      o.side = Number((e.target as HTMLSelectElement).value);
      later();
    };
    r.querySelector<HTMLSelectElement>("#imp-colors")!.onchange = (e) => {
      o.colors = Number((e.target as HTMLSelectElement).value);
      later();
    };
    r.querySelector<HTMLInputElement>("#imp-white")!.onchange = (e) => {
      o.clearWhite = (e.target as HTMLInputElement).checked;
      later();
    };
    let drag: { x: number; y: number } | null = null;
    img.onpointerdown = (e) => {
      e.preventDefault();
      img.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY };
    };
    img.onpointermove = (e) => {
      if (!drag) return;
      const box = img.getBoundingClientRect();
      const side = Math.min(src.w, src.h) / Math.max(1, o.zoom);
      o.cx -= (((e.clientX - drag.x) / box.width) * side) / src.w;
      o.cy -= (((e.clientY - drag.y) / box.height) * side) / src.h;
      o.cx = Math.min(1, Math.max(0, o.cx));
      o.cy = Math.min(1, Math.max(0, o.cy));
      drag = { x: e.clientX, y: e.clientY };
      later();
    };
    img.onpointerup = img.onpointercancel = () => {
      drag = null;
    };
    r.querySelector<HTMLButtonElement>("[data-imp-cancel]")!.onclick = () => (view === "img" && selectedImg ? paintImage() : open(selected));
    r.querySelector<HTMLButtonElement>("[data-imp-save]")!.onclick = () => {
      clearTimeout(timer);
      refresh();
      const name = cleanName(r.querySelector<HTMLInputElement>("#imp-name")!.value);
      if (!name) {
        m.textContent = "Give your picture a name first.";
        return;
      }
      if (!enc || enc.url.length > MAX_IMAGE_CHARS) {
        m.textContent = "Too big to keep. Choose fewer colours or a smaller size.";
        return;
      }
      const item: ImportedImage = {
        id: newImageId((id) => imgs.images.some((x) => x.id === id) || isSaved(id)),
        name,
        url: enc.url,
        w: enc.w,
        h: enc.h,
        colors: enc.colors,
        created: new Date().toISOString(),
      };
      const res = saveImage(imgs, item);
      if (!res.ok) {
        m.textContent = `You can keep ${MAX_IMAGES} imported pictures. Delete one to make room.`;
        return;
      }
      if (!ctx.saveImages(res.store)) {
        m.textContent = "Could not save (the browser storage is full or blocked).";
        return;
      }
      imgs = res.store;
      ctx.changed?.();
      view = "img";
      selectedImg = item.id;
      msg = "Saved.";
      paintImage();
    };
    refresh();
  }

  function paintImage(): void {
    view = "img";
    const it = imgs.images.find((x) => x.id === selectedImg);
    if (!it) {
      open(selected);
      return;
    }
    const uses = imageAssignmentsOf(imgs, it.id);
    ctx.root.innerHTML = `<div class="screen desktop-only studio">
      <div class="studio-top"><h1>Art studio</h1>${okButton()}</div>
      <p class="hint">Imported pictures cannot be edited here. They keep their smooth look in the game.</p>
      <div class="studio-body">
        ${listHtml()}
        <section class="studio-edit">
          <div class="import-preview"><img alt="${esc(it.name)}" src="${it.url}" width="320" height="320"></div>
          <p class="hint">${it.w}×${it.h}, ${it.colors} colours, about ${Math.round((it.url.length * 3) / 4 / 1024)} KB</p>
          <div class="studio-save">
            <label>Name <input id="img-name" maxlength="${MAX_NAME}" value="${esc(it.name)}"></label>
            <button data-img-rename="1" class="secondary">Rename</button>
            <button class="secondary" data-img-dl="gif">Download GIF</button>
            <button class="secondary" data-img-dl="png">Download PNG</button>
            <button class="secondary" data-close="1">Back to the game</button>
          </div>
          <p class="studio-msg" role="status" aria-live="polite">${esc(msg)}</p>
        </section>
        <aside class="studio-use">
          <h2>Use it</h2>
          <div class="studio-assign">
            <label>Story <select id="assign-story">${stories.map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join("")}<option value="*">Every story (you only)</option></select></label>
            <label>Character <select id="assign-char"></select></label>
            <button data-img-assign="1">Use this picture</button>
          </div>
          <h3>Where it is used</h3>
          ${
            uses.length
              ? `<ul class="studio-uses">${uses
                  .map((k) => `<li>${esc(describeKey(k, titleOf, nameOf))}${replacedNote(k)} <button class="secondary small" data-img-unassign="${esc(k)}">Stop using</button></li>`)
                  .join("")}</ul><p class="hint">"Stop using" keeps the picture here.</p>`
              : `<p class="hint">Not used yet.</p>`
          }
          <h3>Delete</h3>
          <button class="secondary danger" data-img-delete="1">Delete this picture…</button>
        </aside>
      </div>
    </div>`;
    bindList();
    fillCharSelect(false);
    const r = ctx.root;
    const persist = (next: ImageStore): boolean => {
      if (!ctx.saveImages(next)) return false;
      imgs = next;
      ctx.changed?.();
      return true;
    };
    r.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () => ctx.close();
    r.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = () => ctx.close();
    r.querySelector<HTMLButtonElement>("[data-img-rename]")!.onclick = () => {
      msg = persist(renameImage(imgs, it.id, r.querySelector<HTMLInputElement>("#img-name")!.value)) ? "Renamed." : "Could not save.";
      paintImage();
    };
    r.querySelectorAll<HTMLButtonElement>("[data-img-dl]").forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.imgDl === "gif") downloadBlob(dataUrlToBlob(it.url), fileName(it.name, "gif"));
        else downloadBlob(await gifToPngBlob(it.url), fileName(it.name, "png"));
      };
    });
    r.querySelector<HTMLButtonElement>("[data-img-assign]")!.onclick = () => {
      const key = `${r.querySelector<HTMLSelectElement>("#assign-story")!.value}:${r.querySelector<HTMLSelectElement>("#assign-char")!.value}`;
      const next = assignImage(imgs, key, it.id);
      if (next !== imgs && persist(next)) {
        // One picture per character: a pixel picture on the same character is released (it stays in the studio).
        if (key in store.assign) {
          const cleared = unassign(store, key);
          if (ctx.save(cleared)) store = cleared;
        }
        msg = "Done. The character now looks like this in the game.";
      } else msg = "Could not use the picture there.";
      paintImage();
    };
    r.querySelectorAll<HTMLButtonElement>("[data-img-unassign]").forEach((b) => {
      b.onclick = () => {
        persist(unassignImage(imgs, b.dataset.imgUnassign!));
        msg = "Stopped using it. The picture is still here.";
        paintImage();
      };
    });
    r.querySelector<HTMLButtonElement>("[data-img-delete]")!.onclick = async () => {
      const n = uses.length;
      const ok = await ctx.confirm(
        `Delete "${it.name}"?`,
        `This erases the picture for good${n ? ` and stops using it for ${n} character${n === 1 ? "" : "s"}` : ""}. You cannot undo this (unless you have a backup file).`,
        "Yes, delete it",
      );
      if (!ok) return;
      persist(deleteImage(imgs, it.id));
      selectedImg = imgs.images[0]?.id ?? null;
      msg = "Deleted.";
      if (selectedImg) paintImage();
      else open(selected);
    };
  }

  open(selected);
}
