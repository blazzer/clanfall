import "./styles.css";
import "./mobile.css";
import {
  choose,
  currentCard,
  isOver,
  newGame,
  result,
  rewind,
  type GameState,
} from "../engine";
import type { Episode, MeterKey } from "../schema/episode";
import { EpisodeSchema } from "../schema/episode";
import { keyToAction } from "./input";
import { meterLabel, speakerLabel } from "./labels";
import {
  clearSave,
  deletePlayer,
  getCurrentPlayer,
  listPlayers,
  loadBest,
  loadLastPlayed,
  loadSave,
  loadSession,
  normalizePlayerName,
  loadPrefs,
  saveBest,
  saveLastPlayed,
  savePrefs,
  saveSession,
  setCurrentPlayer,
  writeSave,
} from "./storage";
import { verdictFor } from "./verdict";
import { renderRosterStrip, companionStatus, renderFates } from "./roster";
import { explainCard, storySoFar } from "./explain";
import { installMusicToggle, setMusic, type Mood } from "./music";
import { attackScene } from "./attack";
import { attackHtml, runAttack } from "./attack-screen";
import { playSfx } from "./sfx";
import {
  EMPTY_ART,
  collapseUrls,
  companionUrl,
  denUrl,
  endingUrl,
  keyArtUrl,
  leaderUrl,
  loadArt,
  playerLookUrl,
  roleUrl,
  type Art,
  type Status,
} from "./art";
import { buildProfile } from "./profiles";
import { EPISODE_SLOTS, layoutPicker, tagline, winEndingId } from "./episodes";
import { WorldVocabSchema } from "../schema/vocabulary";
import { makeMatcher, vocabProfile, vocabTerms } from "./vocab";
import { applyVocab } from "./vocab-dom";
import { RULES } from "./rules";
import { UpcomingListSchema, type Upcoming } from "../schema/upcoming";
import { FacetsSchema } from "../schema/facets";
import { KIND_HINT, KIND_LABEL, KINDS, NO_FILTER, STRAINS, matches, type Filter } from "./facets";
import { installProfilePopups } from "./popup";
import { drawCreature } from "./sprites/draw";
import { drawDen } from "./sprites/den";
import { drawPixelText } from "./sprites/font";
import type { Role } from "./sprites/masks";
import type { Choice, Effects } from "../schema/episode";

type Screen =
  | { name: "who" }
  | { name: "name-entry"; slots: string[]; cursor: number }
  | { name: "picker" }
  | { name: "start"; episode: Episode; confirmReplace?: boolean }
  | { name: "briefing"; episode: Episode }
  | { name: "play"; episode: Episode; state: GameState }
  | {
      name: "fall";
      episode: Episode;
      state: GameState;
      eventIndex: number;
    }
  | { name: "leave"; episode: Episode; state: GameState }
  | { name: "ending"; episode: Episode; state: GameState }
  | { name: "reveal"; episode: Episode; state: GameState }
  | { name: "delete-confirm"; target: string; heldMs: number };

const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ";
const HOLD_MS = 1200;

const episodeModules = import.meta.glob("../episodes/approved/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

const episodes: Episode[] = Object.values(episodeModules)
  .map((raw) => EpisodeSchema.parse(raw))
  .filter((ep) => ep.review.status === "approved")
  .sort((a, b) => {
    if (a.tutorial && !b.tutorial) return -1;
    if (!a.tutorial && b.tutorial) return 1;
    return a.id < b.id ? -1 : 1;
  });

const upcomingModules = import.meta.glob("../episodes/upcoming.json", { eager: true });
const upcoming: Upcoming[] = Object.values(upcomingModules).flatMap((m) =>
  UpcomingListSchema.parse((m as { default: unknown }).default),
);
const facetModules = import.meta.glob("../episodes/facets.json", { eager: true });
const facets = Object.values(facetModules).reduce<ReturnType<typeof FacetsSchema.parse>>(
  (acc, m) => ({ ...acc, ...FacetsSchema.parse((m as { default: unknown }).default) }),
  {},
);
const vocabModules = import.meta.glob("../episodes/vocabulary.json", { eager: true });
const worldVocab = Object.values(vocabModules).flatMap((m) => WorldVocabSchema.parse((m as { default: unknown }).default));
let pickerFilter: Filter = { ...NO_FILTER };
const playableIds = new Set(episodes.map((e) => e.id));
const comingSoon = upcoming.filter((u) => !playableIds.has(u.id));

const app = document.getElementById("app")!;

function shownSoon(): Upcoming[] {
  return comingSoon.filter((u) => matches(facets, u.id, pickerFilter));
}
function facetTags(id: string): string {
  const x = facets[id];
  return x ? `<div class="facet-tags"><span>${KIND_LABEL[x.kind]}</span><span>Strain: ${meterLabel(x.strain)}</span></div>` : "";
}
function filterBar(): string {
  const on = (v: string | null, k: string) => (v === k ? " on" : "");
  const kinds = KINDS.map(
    (k) => `<button class="chip${on(pickerFilter.kind, k)}" data-fkind="${k}" title="${KIND_HINT[k]}">${KIND_LABEL[k]}</button>`,
  ).join("");
  const strains = STRAINS.map(
    (k) => `<button class="chip${on(pickerFilter.strain, k)}" data-fstrain="${k}">${meterLabel(k)}</button>`,
  ).join("");
  const any = pickerFilter.kind || pickerFilter.strain;
  return `<div class="filters"><div><span class="f-h">Kind of crisis</span>${kinds}</div><div><span class="f-h">What breaks first</span>${strains}${any ? `<button class="chip clear" data-fkind="" data-fclear="1">Clear</button>` : ""}</div></div>`;
}

function initialScreen(): Screen {
  const session = loadSession();
  if (session.player && listPlayers().includes(session.player)) {
    return { name: "picker" };
  }
  return { name: "who" };
}

let screen: Screen = initialScreen();
let deleteHoldTimer: number | null = null;
let endingRecorded = false;

function persistScreen(): void {
  const player = getCurrentPlayer();
  saveSession({ player, screen: { name: screen.name } });
}

function setScreen(next: Screen): void {
  screen = next;
  persistScreen();
  render();
}

function affectedMeters(ep: Episode, state: GameState): Set<MeterKey> {
  const card = currentCard(ep, state);
  const keys = new Set<MeterKey>();
  if (!card) return keys;
  for (const ch of card.choices) {
    for (const k of Object.keys(ch.effects.meters ?? {}) as MeterKey[]) {
      keys.add(k);
    }
  }
  return keys;
}

function renderMeters(ep: Episode, state: GameState): string {
  const pips = affectedMeters(ep, state);
  const order: MeterKey[] = ["food", "unity", "strength", "honor"];
  return `<div class="meters">${order
    .map((k) => {
      const v = state.meters[k];
      return `<div class="meter" data-meter="${k}">
        <div class="label">${meterLabel(k)}</div>
        <div class="bar">
          <div class="fill" style="width:${v}%"></div>
          <div class="pip ${pips.has(k) ? "on" : ""}" style="left:calc(${v}% - 3px)"></div>
        </div>
      </div>`;
    })
    .join("")}</div>`;
}

function switchPlayerBar(): string {
  const name = getCurrentPlayer() ?? "?";
  return `<div class="player-bar">Playing as <strong>${name}</strong>
    <button class="secondary small" data-switch="1">Switch player</button>
  </div>`;
}

function beginEpisode(ep: Episode): void {
  clearSave(ep.id);
  endingRecorded = false;
  setScreen({ name: "briefing", episode: ep });
}

function startPlay(ep: Episode): void {
  const seed = (Date.now() ^ 0x9e3779b9) >>> 0;
  const prefs = loadPrefs();
  const difficulty =
    ep.tutorial || prefs.difficulty === "easy" ? "easy" : "normal";
  if (ep.tutorial && prefs.hints !== true) {
    savePrefs({ ...prefs, hints: true, difficulty: "easy" });
  }
  const state = newGame(ep, seed, { difficulty });
  writeSave(ep.id, state);
  endingRecorded = false;
  setScreen({ name: "play", episode: ep, state });
}

const factionName = (ep: Episode, id: string): string =>
  ep.factions.find((f) => f.id === id)?.name ?? id;
const companionName = (ep: Episode, id: string): string =>
  ep.companions?.find((c) => c.id === id)?.name ?? id;

function hintIcons(fx: Effects, ep: Episode): string {
  const prefs = (() => {
    try {
      return loadPrefs();
    } catch {
      return { difficulty: "normal" as const, hints: true };
    }
  })();
  if (!prefs.hints) return "";
  const bits: string[] = [];
  for (const k of Object.keys(fx.meters ?? {})) bits.push(`◆${meterLabel(k as MeterKey)}`);
  for (const k of Object.keys(fx.relations ?? {}).sort()) bits.push(`◇${factionName(ep, k)}`);
  for (const k of Object.keys(fx.trust ?? {}).sort()) bits.push(`♥${companionName(ep, k)}`);
  if ((fx.kill ?? []).length) bits.push("✕");
  if (!bits.length) return "";
  return `<span class="hints">${bits.join(" ")}</span>`;
}

function choiceLabel(ch: Choice, i: number, ep: Episode): string {
  return `<kbd>${i + 1}</kbd> ${ch.label} ${hintIcons(ch.effects, ep)}`;
}

function afterChoice(ep: Episode, next: GameState): void {
  if (next.events.length > 0) {
    setScreen({ name: "fall", episode: ep, state: next, eventIndex: 0 });
    return;
  }
  if (isOver(next)) {
    writeSave(ep.id, next);
    setScreen({ name: "ending", episode: ep, state: next });
  } else {
    writeSave(ep.id, next);
    setScreen({ name: "play", episode: ep, state: next });
  }
}

function recordEnding(ep: Episode, state: GameState): void {
  if (endingRecorded) return;
  endingRecorded = true;
  const r = result(ep, state);
  const collapsed = Boolean(
    r.ending.collapseMeter || r.ending.collapse || state.turn < ep.turns,
  );
  const reachedLast = state.turn >= ep.turns && !r.ending.collapseMeter && !r.ending.collapse;
  const history = ep.computed?.historyScore ?? 0;
  saveBest(ep.id, {
    bestScore: r.score,
    beatHistory: reachedLast && r.score > history,
    lastEndingId: r.ending.id,
    collapsed: collapsed && !reachedLast,
  });
}

function pickChoice(ep: Episode, state: GameState, i: number): void {
  afterChoice(ep, choose(ep, state, i));
}

function narrow(): string {
  return `<div class="narrow"><p>Please play on a computer<br/>(at least 1024×640).</p></div>`;
}

const arts = new Map<string, Art>();
let pageBg: string | null = null;

/** One random shared collapse scene per page load, shown dim behind the list screens. */
function bgLayer(): string {
  if (!pageBg) {
    const all = [...arts.values()].flatMap((a) => collapseUrls(a));
    const uniq = [...new Set(all)];
    pageBg = uniq.length ? uniq[Math.floor(Math.random() * uniq.length)]! : "";
  }
  return pageBg ? `<div class="page-bg" style="background-image:url(${pageBg})"></div>` : "";
}

function showRules(): void {
  showModal(
    "How to play",
    `<ol class="rules">${RULES.map((r) => `<li><strong>${r.title}.</strong> ${r.text}</li>`).join("")}</ol>`,
    false,
  );
}

function showModal(title: string, body: string, link = true): void {
  const el = document.createElement("div");
  el.className = "modal-back";
  el.innerHTML = `<div class="modal" role="dialog" aria-label="${title}">
    <h2>${title}</h2>
    <div class="modal-body">${body}</div>
    <div class="actions"><button data-close="1">Got it</button></div></div>`;
  const close = () => {
    el.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      close();
      e.stopPropagation();
    }
  };
  el.onclick = (e) => {
    if (e.target === el) close();
  };
  el.querySelector<HTMLButtonElement>("[data-close]")!.onclick = close;
  window.addEventListener("keydown", onKey, true);
  document.body.appendChild(el);
  if (link) linkVocabulary(el, ".modal-body");
}
function artOf(ep: Episode): Art {
  return arts.get(ep.id) ?? EMPTY_ART;
}

function setArt(el: HTMLElement, url: string | null): void {
  if (!url) return;
  el.style.background = `center / cover no-repeat url(${url})`;
  el.classList.add("has-art");
}

/** Colour placeholders first, then generated art where an approved manifest has it. */
function paintPortraits(ep: Episode, root: ParentNode = app): void {
  paintPlaceholderPortraits(root);
  const art = artOf(ep);
  root.querySelectorAll<HTMLElement>(".roster-portrait[data-pelt]").forEach((el) => {
    const status = (el.dataset.status ??
      el.closest<HTMLElement>("[data-status]")?.dataset.status ??
      "alive") as Status;
    setArt(el, companionUrl(art, el.dataset.pelt!, status));
  });
  root.querySelectorAll<HTMLElement>("[data-leaderface]").forEach((el) => {
    setArt(el, leaderUrl(art, el.dataset.leaderface!));
  });
  root.querySelectorAll<HTMLElement>("[data-you]").forEach((el) => {
    setArt(el, playerLookUrl(art, `${getCurrentPlayer() ?? ""}:${ep.id}`));
  });
}

function paintPlaceholderPortraits(root: ParentNode = app): void {
  const colors = ["#3e8fb0", "#7a5ba6", "#f2a541", "#4e7a3a", "#c4502b", "#6b6e78"];
  root.querySelectorAll<HTMLElement>(".roster-portrait[data-pelt]").forEach((el) => {
    const id = el.dataset.pelt ?? "";
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h + id.charCodeAt(i) * (i + 1)) % colors.length;
    el.style.background = colors[h]!;
  });
}

const BATTLE_WORDS = /\b(fight|fights|raid|raids|attack|battle|clash|charge|army|fleet|warriors|siege|storm the)\b/i;

function moodFor(sc: Screen): { id: string; mood: Mood } {
  if (!("episode" in sc)) return { id: "menu", mood: "calm" };
  const ep = sc.episode;
  if (sc.name === "fall") {
    const ev = sc.state.events[sc.eventIndex];
    return { id: ep.id, mood: ev?.kind === "attack" ? "battle" : ev?.kind === "warning" ? "tense" : "sad" };
  }
  if (sc.name === "ending" || sc.name === "reveal") {
    const end = ep.endings.find((e) => e.id === sc.state.endingId);
    return { id: ep.id, mood: end && (end.collapseMeter || end.collapse || end.leaderFalls) ? "sad" : "calm" };
  }
  if (sc.name === "play" || sc.name === "leave") {
    const card = currentCard(ep, sc.state);
    const fight =
      card &&
      (BATTLE_WORDS.test(card.text) ||
        card.choices.some((c) => (c.effects.kill ?? []).length > 0 || (c.effects.meters?.strength ?? 0) <= -15));
    if (fight) return { id: ep.id, mood: "battle" };
    const low = Math.min(...Object.values(sc.state.meters));
    return { id: ep.id, mood: low < 35 ? "tense" : "calm" };
  }
  return { id: ep.id, mood: "calm" };
}

/** Underline vocabulary in the story text of the current screen. Scope = elements that hold in-world prose. */
const VOCAB_SCOPE = ".vscope, .card-panel .text, .card-panel .choices button, .card-panel .lesson";
function linkVocabulary(root: ParentNode = app, scope = VOCAB_SCOPE): void {
  if (!("episode" in screen)) return;
  applyVocab(root, scope, makeMatcher(vocabTerms(screen.episode, worldVocab)));
}

function render(): void {
  renderScreen();
  linkVocabulary();
}

function renderScreen(): void {
  const m = moodFor(screen);
  setMusic(m.id, m.mood);
  if (screen.name === "who") {
    const players = listPlayers();
    app.innerHTML = `${bgLayer()}${narrow()}<div class="screen desktop-only">
      <canvas id="title-font" height="24"></canvas>
      <h1>Who is playing?</h1>
      <div class="tile-grid">
        ${players
          .map(
            (n) =>
              `<button class="tile player-tile" data-pick="${n}"><strong>${n}</strong></button>`,
          )
          .join("")}
        <button class="tile" data-new="1"><strong>New player</strong></button>
      </div>
      ${
        players.length
          ? `<p class="hint">Hold Delete to remove a profile.</p>
             <div class="tile-grid delete-row">
               ${players
                 .map(
                   (n) =>
                     `<button class="secondary small" data-del="${n}">Delete ${n}</button>`,
                 )
                 .join("")}
             </div>`
          : ""
      }
    </div>`;
    const title = app.querySelector<HTMLCanvasElement>("#title-font");
    if (title) drawPixelText(title, "CLANFALL", "#e8e3c8", 4);
    app.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((btn) => {
      btn.onclick = () => {
        setCurrentPlayer(btn.dataset.pick!);
        setScreen({ name: "picker" });
      };
    });
    app.querySelector<HTMLButtonElement>("[data-new]")!.onclick = () => {
      setScreen({ name: "name-entry", slots: ["A", "A", "A", " ", " ", " "], cursor: 0 });
    };
    app.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((btn) => {
      const target = btn.dataset.del!;
      btn.onpointerdown = () => {
        setScreen({ name: "delete-confirm", target, heldMs: 0 });
        const started = performance.now();
        if (deleteHoldTimer !== null) window.clearInterval(deleteHoldTimer);
        deleteHoldTimer = window.setInterval(() => {
          if (screen.name !== "delete-confirm") {
            if (deleteHoldTimer !== null) window.clearInterval(deleteHoldTimer);
            return;
          }
          const held = performance.now() - started;
          screen = { ...screen, heldMs: held };
          if (held >= HOLD_MS) {
            if (deleteHoldTimer !== null) window.clearInterval(deleteHoldTimer);
            deleteHoldTimer = null;
            deletePlayer(target);
            setScreen({ name: "who" });
            return;
          }
          render();
        }, 50);
      };
    });
    return;
  }

  if (screen.name === "delete-confirm") {
    const pct = Math.min(100, (screen.heldMs / HOLD_MS) * 100);
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      <h1>Delete ${screen.target}?</h1>
      <p>Keep holding to confirm. Release to cancel.</p>
      <div class="hold-bar"><div class="hold-fill" style="width:${pct}%"></div></div>
      <button class="secondary" data-cancel="1">Cancel</button>
    </div>`;
    const cancel = () => {
      if (deleteHoldTimer !== null) window.clearInterval(deleteHoldTimer);
      deleteHoldTimer = null;
      window.onpointerup = null;
      setScreen({ name: "who" });
    };
    window.onpointerup = cancel;
    app.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = cancel;
    return;
  }

  if (screen.name === "name-entry") {
    const { slots, cursor } = screen;
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      <h1>Enter your name</h1>
      <p class="hint">3 to 6 characters. Leave the last slots blank for a shorter name.</p>
      <div class="name-slots">
        ${slots
          .map(
            (ch, i) =>
              `<button class="name-slot ${i === cursor ? "active" : ""}" data-slot="${i}">
                <canvas data-slot-canvas="${i}" height="32"></canvas>
              </button>`,
          )
          .join("")}
      </div>
      <div class="actions">
        <button data-up="1">▲</button>
        <button data-down="1">▼</button>
        <button data-ok="1">Enter</button>
        <button class="secondary" data-back="1">Back</button>
      </div>
    </div>`;
    slots.forEach((ch, i) => {
      const c = app.querySelector<HTMLCanvasElement>(`[data-slot-canvas="${i}"]`);
      if (c) drawPixelText(c, ch === " " ? "_" : ch, "#e8e3c8", 4);
    });
    const bump = (delta: number) => {
      if (screen.name !== "name-entry") return;
      const i = screen.cursor;
      const idx = CHARSET.indexOf(screen.slots[i]!);
      const next = CHARSET[(idx + delta + CHARSET.length) % CHARSET.length]!;
      const slotsNext = [...screen.slots];
      slotsNext[i] = next;
      screen = { ...screen, slots: slotsNext };
      render();
    };
    app.querySelectorAll<HTMLButtonElement>("[data-slot]").forEach((btn) => {
      btn.onclick = () => {
        if (screen.name !== "name-entry") return;
        screen = { ...screen, cursor: Number(btn.dataset.slot) };
        render();
      };
    });
    app.querySelector<HTMLButtonElement>("[data-up]")!.onclick = () => bump(1);
    app.querySelector<HTMLButtonElement>("[data-down]")!.onclick = () => bump(-1);
    app.querySelector<HTMLButtonElement>("[data-ok]")!.onclick = () => {
      if (screen.name !== "name-entry") return;
      const name = normalizePlayerName(screen.slots.join("").replace(/ /g, ""));
      if (!name) return;
      setCurrentPlayer(name);
      setScreen({ name: "picker" });
    };
    app.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => {
      setScreen({ name: "who" });
    };
    return;
  }

  if (screen.name === "play" && getCurrentPlayer()) saveLastPlayed(screen.episode.id);

  if (screen.name === "picker") {
    if (!getCurrentPlayer()) {
      setScreen({ name: "who" });
      return;
    }
    app.innerHTML = `${bgLayer()}${narrow()}<div class="screen desktop-only">
      ${switchPlayerBar()}
      <canvas id="title-font" height="24"></canvas>
      <p>Lead a clan through a crisis. Then see if you beat history.</p>
      ${filterBar()}
      ${(() => {
        const { pinned, rest } = layoutPicker(episodes, loadLastPlayed());
        const tile = (ep: Episode, isPinned: boolean) => {
          const best = loadBest(ep.id);
          const saved = loadSave(ep.id);
          const badge = best?.beatHistory ? " · Beat history" : "";
          const score = best && !best.collapsed ? `Best ${best.bestScore}` : best?.collapsed ? "Collapsed run" : "Not played";
          const cont = saved?.over
            ? `<div class="continue">Finished · see your ending</div>`
            : saved
              ? `<div class="continue">Continue (turn ${saved.turn} of ${ep.turns})</div>`
              : "";
          const win = winEndingId(ep);
          const bg = win ? endingUrl(artOf(ep), win) : null;
          const style = bg
            ? ` style="background-image:linear-gradient(rgba(11,16,34,.45),rgba(11,16,34,.88)),url(${bg})"`
            : "";
          const tut = ep.tutorial ? `<span class="tut-badge">Tutorial${isPinned && !best ? " · start here" : ""}</span>` : "";
          const rules = ep.tutorial ? `<button class="secondary rules-btn" data-rules="1">Explain rules</button>` : "";
          return `<div class="ep-row${ep.tutorial ? " tutorial" : ""}"><button class="tile ep-tile" data-ep="${ep.id}"${style}>${tut}<strong>${ep.title}</strong><div class="tagline">${tagline(ep)}</div><div class="ep-meta">${score}${badge}</div>${cont}</button>${rules}</div>`;
        };
        const built = rest.filter((ep) => matches(facets, ep.id, pickerFilter)).map((ep) => tile(ep, false));
        const soon = shownSoon()
          .slice(0, Math.max(0, EPISODE_SLOTS - 1 - rest.length))
          .map(
            (u) =>
              `<div class="tile ep-tile soon" aria-disabled="true"><span class="soon-badge">Coming soon</span><strong>${u.title}</strong><div class="tagline">${u.tagline}</div>${facetTags(u.id)}</div>`,
          );
        const cells = [...built, ...soon];
        return `${pinned ? `<div class="ep-pinned">${tile(pinned, true)}</div>` : ""}
      <h2 class="soon-h">More episodes (${cells.length})</h2>
      <div class="ep-grid">${cells.join("") || `<p class="hint">No stories match these filters.</p>`}</div>`;
      })()}
    </div>`;
    const title = app.querySelector<HTMLCanvasElement>("#title-font");
    if (title) drawPixelText(title, "CLANFALL", "#e8e3c8", 4);
    app.querySelectorAll<HTMLButtonElement>("[data-rules]").forEach((b) => (b.onclick = showRules));
    app.querySelectorAll<HTMLButtonElement>("[data-fkind],[data-fstrain]").forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.fkind;
        const st = b.dataset.fstrain;
        if (b.dataset.fclear) pickerFilter = { ...NO_FILTER };
        else if (k !== undefined) pickerFilter = { ...pickerFilter, kind: pickerFilter.kind === k ? null : k };
        else if (st !== undefined) pickerFilter = { ...pickerFilter, strain: pickerFilter.strain === st ? null : st };
        render();
      };
    });
    app.querySelectorAll<HTMLButtonElement>(".ep-tile").forEach((btn) => {
      btn.onclick = () => {
        const ep = episodes.find((e) => e.id === btn.dataset.ep)!;
        const saved = loadSave(ep.id);
        if (saved?.over) {
          // A finished episode opens on its result; the splash is only for starting a mission.
          endingRecorded = true;
          setScreen({ name: "ending", episode: ep, state: saved });
        } else {
          setScreen({ name: "start", episode: ep });
        }
      };
    });
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
    return;
  }

  if (screen.name === "start") {
    const ep = screen.episode;
    const saved = loadSave(ep.id);
    if (screen.confirmReplace) {
      app.innerHTML = `${narrow()}<div class="screen desktop-only">
        ${switchPlayerBar()}
        <h1>${ep.title}</h1>
        <p>Replace your saved game?</p>
        <div class="actions">
          <button data-replace="1">Replace and begin</button>
          <button class="secondary" data-cancel="1">Keep save</button>
        </div>
      </div>`;
      app.querySelector<HTMLButtonElement>("[data-replace]")!.onclick = () => {
        clearSave(ep.id);
        beginEpisode(ep);
      };
      app.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () => {
        setScreen({ name: "start", episode: ep });
      };
      app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
        setCurrentPlayer(null);
        setScreen({ name: "who" });
      };
      return;
    }
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      ${switchPlayerBar()}
      ${
        keyArtUrl(artOf(ep))
          ? `<div class="keyart"><img src="${keyArtUrl(artOf(ep))}" alt=""><canvas id="keyart-title" height="48"></canvas></div><h1 class="sr-only">${ep.title}</h1>`
          : `<h1>${ep.title}</h1>`
      }
      <div class="lore">
        <p class="lore-lead">You lead a cat clan.</p>
        <p class="vscope">${ep.intro?.premise ?? ""}</p>
        ${ep.intro?.goal ? `<p class="mission vscope"><strong>Your mission:</strong> ${ep.intro.goal}</p>` : ""}
      </div>
      <div class="actions">
        ${
          saved?.over
            ? `<button data-resume="1">See your ending</button>`
            : saved
              ? `<button data-resume="1">Continue (turn ${saved.turn} of ${ep.turns})</button>`
              : ""
        }
        <button data-begin="1">${saved?.over ? "Play again" : saved ? "Begin new" : "Begin"}</button>
        <button class="secondary" data-back="1">Back</button>
      </div>
    </div>`;
    const kt = app.querySelector<HTMLCanvasElement>("#keyart-title");
    if (kt) drawPixelText(kt, ep.title, "#e8e3c8", 3);
    const resume = app.querySelector<HTMLButtonElement>("[data-resume]");
    if (resume) {
      resume.onclick = () => {
        const state = loadSave(ep.id);
        if (state?.over) {
          endingRecorded = true;
          setScreen({ name: "ending", episode: ep, state });
        } else if (state) {
          endingRecorded = false;
          setScreen({ name: "play", episode: ep, state });
        }
      };
    }
    app.querySelector<HTMLButtonElement>("[data-begin]")!.onclick = () => {
      if (saved?.over) {
        beginEpisode(ep);
      } else if (saved) {
        setScreen({ name: "start", episode: ep, confirmReplace: true });
      } else {
        beginEpisode(ep);
      }
    };
    app.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => {
      setScreen({ name: "picker" });
    };
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
    return;
  }

  if (screen.name === "briefing") {
    const ep = screen.episode;
    const intro = ep.intro;
    const cast = (ep.companions ?? [])
      .map(
        (c) =>
          `<div class="cast-card" data-profile="companion:${c.id}" tabindex="0"><div class="roster-portrait" data-pelt="${c.id}"></div><strong>${c.name}</strong><p>${c.blurb ?? c.role}</p></div>`,
      )
      .join("");
    const rivals = (intro?.rivals ?? [])
      .map((r) => {
        const fac = ep.factions.find((f) => f.id === r.factionId);
        const lead = fac?.leader ? ` Leader: ${fac.leader.name}.` : "";
        return `<div class="rival-card"${fac?.leader ? ` data-profile="leader:${fac.id}" tabindex="0"` : ""}>${fac?.leader ? `<div class="roster-portrait" data-leaderface="${fac.id}"></div>` : ""}<strong>${fac?.name ?? r.factionId}</strong><p>${r.blurb}${lead}</p></div>`;
      })
      .join("");
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      ${switchPlayerBar()}
      <h1>${ep.title}</h1>
      ${intro ? `<p class="true-from">A true story from ${intro.trueStoryFrom}</p>
      <p class="vscope">${intro.premise}</p>
      <p class="vscope"><strong>Goal:</strong> ${intro.goal}</p>
      <p class="vscope">${intro.yourClan.blurb}</p>
      ${
        intro.glossary?.length
          ? `<h2>Words in this story</h2><ul class="glossary">${intro.glossary.map((g) => `<li><strong>${g.term}:</strong> ${g.meaning}</li>`).join("")}</ul>`
          : ""
      }` : "<p>Lead your clan through the crisis.</p>"}
      <h2>Cast</h2>
      <div class="cast-row">${cast}</div>
      <h2>Other clans</h2>
      <div class="cast-row">${rivals}</div>
      <div class="actions">
        <button data-begin="1">Begin</button>
        <button class="secondary" data-back="1">Back</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("[data-begin]")!.onclick = () => {
      startPlay(ep);
    };
    app.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => {
      setScreen({ name: "start", episode: ep });
    };
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
    paintPortraits(ep);
    return;
  }

  if (screen.name === "fall") {
    const { episode: ep, state, eventIndex } = screen;
    const ev = state.events[eventIndex];
    if (!ev) {
      afterChoice(ep, { ...state, events: [] });
      return;
    }
    const goOn = () => {
      const nextIndex = eventIndex + 1;
      if (nextIndex < state.events.length) {
        setScreen({ name: "fall", episode: ep, state, eventIndex: nextIndex });
      } else if (isOver(state)) {
        writeSave(ep.id, { ...state, events: [] });
        setScreen({ name: "ending", episode: ep, state: { ...state, events: [] } });
      } else {
        writeSave(ep.id, { ...state, events: [] });
        setScreen({ name: "play", episode: ep, state: { ...state, events: [] } });
      }
    };
    if (ev.kind === "warning") {
      const faction = ep.factions.find((f) => f.id === ev.factionId);
      app.innerHTML = `${narrow()}<div class="screen desktop-only warning-screen">
        <div class="roster-portrait large" data-leaderface="${ev.factionId}" data-profile="leader:${ev.factionId}" style="background:#c4502b"></div>
        <h1>⚠ ${faction?.name ?? "A clan"} is not happy with you</h1>
        <p class="vscope">${ev.line}</p>
        <div class="actions"><button data-continue="1">Continue</button></div>
      </div>`;
      app.querySelector<HTMLButtonElement>("[data-continue]")!.onclick = goOn;
      playSfx("alarm");
      paintPortraits(ep);
      return;
    }
    if (ev.kind === "attack") {
      const scene = attackScene(ep, ev, { protectorTurned: Boolean(ev.protectorId && state.turnedCompanions.includes(ev.protectorId)) });
      app.innerHTML = `${narrow()}<div class="screen desktop-only attack-screen">${attackHtml(scene)}</div>`;
      paintPortraits(ep);
      const root = app.querySelector<HTMLElement>(".attack-screen")!;
      runAttack(root, scene, () => undefined);
      root.querySelector<HTMLButtonElement>("[data-continue]")!.onclick = goOn;
      return;
    }
    const companion = ep.companions?.find((c) => c.id === ev.companionId);
    const title =
      ev.kind === "fallen"
        ? `${companion?.name ?? ev.companionId} has fallen`
        : `${companion?.name ?? ev.companionId} has turned against you`;
    app.innerHTML = `${narrow()}<div class="screen desktop-only fall-screen">
      <div class="roster-portrait large" data-profile="companion:${ev.companionId}" data-pelt="${ev.companionId}" data-status="${ev.kind === "fallen" ? "fallen" : "turned"}"></div>
      <h1>${title}</h1>
      <p class="vscope">${ev.line}</p>
      <div class="actions">
        <button data-continue="1">Continue</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("[data-continue]")!.onclick = goOn;
    paintPortraits(ep);
    return;
  }

  if (screen.name === "leave") {
    const { episode: ep, state } = screen;
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      <h1>Leave episode?</h1>
      <div class="actions">
        <button data-keep="1"><kbd>1</kbd> Keep playing</button>
        <button data-save="1"><kbd>2</kbd> Save and leave</button>
        <button class="secondary" data-abandon="1"><kbd>3</kbd> Abandon episode</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("[data-keep]")!.onclick = () => {
      setScreen({ name: "play", episode: ep, state });
    };
    app.querySelector<HTMLButtonElement>("[data-save]")!.onclick = () => {
      writeSave(ep.id, state);
      setScreen({ name: "picker" });
    };
    app.querySelector<HTMLButtonElement>("[data-abandon]")!.onclick = () => {
      clearSave(ep.id);
      setScreen({ name: "picker" });
    };
    return;
  }

  if (screen.name === "play") {
    const { episode: ep, state } = screen;
    if (isOver(state)) {
      setScreen({ name: "ending", episode: ep, state });
      return;
    }
    const card = currentCard(ep, state)!;
    const delayed = state.lastDelayedMessages ?? [];
    const banners = delayed.map((t) => `<div class="banner">Remember when… ${t}</div>`).join("");
    const after = state.lastAfter
      ? `<div class="after-line">${state.lastAfter}</div>`
      : "";
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      ${switchPlayerBar()}
      <canvas id="play-title" height="24"></canvas>
      <div class="play-top">
        <p class="turn-meta">Turn ${state.turn}/${ep.turns}${
          state.difficulty === "easy" ? " · Easy" : ""
        }</p>
        <div class="play-actions">
          ${
            state.difficulty === "easy" && state.rewindSnapshot
              ? `<button class="secondary small" data-rewind="1">Rewind</button>`
              : ""
          }
          <button class="secondary small" data-story="1">The story so far</button>
          <button class="secondary small" data-leave="1">Leave</button>
        </div>
      </div>
      ${renderMeters(ep, state)}
      ${renderRosterStrip(ep, state, { speakingId: card.speakerCompanion ?? null })}
      <div class="stage">
        <div class="den">
          <canvas id="den-bg"></canvas>
          <canvas id="speaker-sprite" class="speaker-canvas"></canvas>
        </div>
        <div class="card-panel">
          ${banners}
          ${after}
          ${card.lesson ? `<div class="lesson">${card.lesson}</div>` : ""}
          <div class="speaker">${
            card.speakerCompanion
              ? `${ep.companions?.find((c) => c.id === card.speakerCompanion)?.name ?? card.speakerCompanion}<span class="role"> · ${speakerLabel(card.speaker)}</span>`
              : card.speakerFaction && card.speaker === "envoy"
                ? `${speakerLabel(card.speaker)} from ${factionName(ep, card.speakerFaction)}`
                : speakerLabel(card.speaker)
          }</div>
          <p class="text">${card.text}</p>
          <button class="secondary small explain-btn" data-explain="1" title="Explain this in plain words">? Explain</button>
          <div class="choices">
            ${card.choices
              .map((ch, i) => {
                const why =
                  ch.why && (ep.tutorial || loadPrefs().hints)
                    ? `<div class="why">${ch.why}</div>`
                    : "";
                const mark = ch.obvious ? `<span class="obvious">obvious</span> ` : "";
                return `<button data-choice="${i}">${mark}${choiceLabel(ch, i, ep)}${why}</button>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    </div>`;

    const playTitle = app.querySelector<HTMLCanvasElement>("#play-title");
    if (playTitle) drawPixelText(playTitle, ep.title, "#e8e3c8", 2);
    const denBg = app.querySelector<HTMLCanvasElement>("#den-bg");
    const dUrl = denUrl(artOf(ep));
    if (denBg && dUrl) {
      const img = document.createElement("img");
      img.id = "den-bg";
      img.src = dUrl;
      img.alt = "";
      denBg.replaceWith(img);
    } else if (denBg) drawDen(denBg, 640, 280);
    const sprite = app.querySelector<HTMLCanvasElement>("#speaker-sprite");
    const art = artOf(ep);
    const speakerKey = card.speakerCompanion
      ? `companion:${card.speakerCompanion}`
      : card.speakerLeader && card.speakerFaction
        ? `leader:${card.speakerFaction}`
        : null;
    const speakerUrl = card.speakerCompanion
      ? companionUrl(art, card.speakerCompanion, companionStatus(state, card.speakerCompanion))
      : card.speakerLeader && card.speakerFaction
        ? leaderUrl(art, card.speakerFaction)
        : roleUrl(art, card.speaker);
    if (sprite && speakerUrl) {
      const img = document.createElement("img");
      img.className = "speaker-canvas speaker-img";
      img.src = speakerUrl;
      img.alt = card.speaker;
      if (speakerKey) img.dataset.profile = speakerKey;
      sprite.replaceWith(img);
    } else if (sprite) {
      if (speakerKey) sprite.dataset.profile = speakerKey;
      const faction =
        card.speaker === "envoy" && card.speakerFaction
          ? card.speakerFaction
          : "player";
      const species =
        state.factionSpecies[faction] ?? state.playerSpecies;
      drawCreature(sprite, species, card.speaker as Role, faction, 5);
    }

    app.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach((btn) => {
      btn.onclick = () => pickChoice(ep, state, Number(btn.dataset.choice));
    });
    app.querySelector<HTMLButtonElement>("[data-explain]")!.onclick = () =>
      showModal("Explain", explainCard(ep, card, ep.tutorial === true || loadPrefs().hints));
    app.querySelector<HTMLButtonElement>("[data-story]")!.onclick = () =>
      showModal("The story so far", storySoFar(ep, state));
    const rewindBtn = app.querySelector<HTMLButtonElement>("[data-rewind]");
    if (rewindBtn) {
      rewindBtn.onclick = () => {
        const prev = rewind(ep, state);
        writeSave(ep.id, prev);
        setScreen({ name: "play", episode: ep, state: prev });
      };
    }
    app.querySelector<HTMLButtonElement>("[data-leave]")!.onclick = () => {
      setScreen({ name: "leave", episode: ep, state });
    };
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
    paintPortraits(ep);
    return;
  }

  if (screen.name === "ending") {
    const { episode: ep, state } = screen;
    recordEnding(ep, state);
    const r = result(ep, state);
    const history = ep.computed?.historyScore ?? 0;
    const v = verdictFor(ep, state);
    const scale = Math.max(100, v.score, history, 1);
    const bar = (label: string, n: number, cls: string) =>
      `<div class="score-row"><span>${label}</span><div class="score-track"><div class="score-fill ${cls}" style="width:${Math.max(2, Math.min(100, (Math.max(n, 0) / scale) * 100)).toFixed(0)}%"></div></div><strong>${n.toFixed(0)}</strong></div>`;
    app.innerHTML = `${narrow()}<div class="screen desktop-only ending ending-${v.tier}">
      ${switchPlayerBar()}
      <div class="verdict-band ${v.tier}">
        <div class="verdict-badge" aria-hidden="true">${v.badge}</div>
        <div>
          <h1 class="verdict-title">${v.headline}</h1>
          ${v.stars ? `<div class="stars" aria-label="${v.stars} of 3 stars">${"★".repeat(v.stars)}<span class="dim">${"★".repeat(3 - v.stars)}</span></div>` : ""}
        </div>
        ${v.tier === "lose" ? "" : `<div class="confetti" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`}
      </div>
      <p class="verdict-why">${v.why}</p>
      ${(() => {
        // An ending without its own picture borrows one from a sibling of the same kind (e.g. another leader-falls ending).
        const u =
          endingUrl(artOf(ep), r.ending.id, r.ending.collapseMeter) ??
          (r.ending.leaderFalls
            ? (ep.endings
                .filter((x) => x.leaderFalls && x.id !== r.ending.id)
                .map((x) => endingUrl(artOf(ep), x.id))
                .find(Boolean) ?? null)
            : null);
        return u ? `<img class="ending-art" src="${u}" alt="">` : "";
      })()}
      <h2 class="ending-name">${r.ending.title}</h2>
      <p class="vscope">${r.ending.text}</p>
      <div class="score-card">
        ${bar("Your score", v.score, v.tier)}
        ${v.tier === "lose" || ep.tutorial ? "" : bar("History", history, "history")}
      </div>
      ${renderFates(ep, state, Boolean(r.ending.leaderFalls))}
      <div class="actions">
        <button data-reveal="1">${ep.tutorial ? "What was going on" : "See what really happened"}</button>
        <button class="secondary" data-story="1">The story so far</button>
        <button class="secondary" data-again="1">Play again</button>
        <button class="secondary" data-picker="1">Episode list</button>
      </div>
    </div>`;
    paintPortraits(ep);
    app.querySelector<HTMLButtonElement>("[data-story]")!.onclick = () =>
      showModal("The story so far", storySoFar(ep, state));
    app.querySelector<HTMLButtonElement>("[data-again]")!.onclick = () => beginEpisode(ep);
    const revealBtn = app.querySelector<HTMLButtonElement>("[data-reveal]");
    if (revealBtn) {
      revealBtn.onclick = () => setScreen({ name: "reveal", episode: ep, state });
    }
    app.querySelector<HTMLButtonElement>("[data-picker]")!.onclick = () => {
      setScreen({ name: "picker" });
    };
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
    return;
  }

  if (screen.name === "reveal") {
    const { episode: ep, state } = screen;
    const r = result(ep, state);
    const rev = ep.reveal;
    const story = rev.mode === "story" || ep.tutorial;
    app.innerHTML = `${narrow()}<div class="screen desktop-only reveal">
      ${switchPlayerBar()}
      <h1>${story ? "What was going on" : "Reveal"}</h1>
      <p>You ended at turn ${state.turn}.</p>
      <p><strong>${rev.realEvent}</strong> — ${rev.when}, ${rev.where}</p>
      ${
        story
          ? ""
          : `<p>Your score ${r.score} vs history ${ep.computed?.historyScore?.toFixed(0) ?? "?"}</p>`
      }
      <blockquote>${rev.whatHappened}</blockquote>
      <p><em>${story ? "What you couldn't know at first:" : "They couldn't know:"}</em> ${rev.whatTheyCouldntKnow}</p>
      <h3>${story ? "Who was who" : "Faction map"}</h3>
      <ul>${Object.entries(rev.factionMap)
        .map(([k, v]) => `<li>${factionName(ep, k)} → ${v}</li>`)
        .join("")}</ul>
      ${
        rev.companionMap
          ? `<ul>${Object.entries(rev.companionMap)
              .map(([k, v]) => `<li>${companionName(ep, k)} → ${v}</li>`)
              .join("")}</ul>`
          : ""
      }
      ${
        story
          ? ""
          : `<h3>Sources</h3><ul>${rev.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a></li>`).join("")}</ul>`
      }
      <div class="actions">
        <button data-ending="1">Back to the ending</button>
        <button class="secondary" data-picker="1">Back to episodes</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("[data-ending]")!.onclick = () =>
      setScreen({ name: "ending", episode: ep, state });
    app.querySelector<HTMLButtonElement>("[data-picker]")!.onclick = () => {
      setScreen({ name: "picker" });
    };
    app.querySelector<HTMLButtonElement>("[data-switch]")!.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
  }
}

window.addEventListener("keydown", (e) => {
  if (screen.name === "name-entry") {
    if (e.key === "ArrowLeft") {
      screen = { ...screen, cursor: Math.max(0, screen.cursor - 1) };
      render();
      return;
    }
    if (e.key === "ArrowRight") {
      screen = { ...screen, cursor: Math.min(5, screen.cursor + 1) };
      render();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const delta = e.key === "ArrowUp" ? 1 : -1;
      const idx = CHARSET.indexOf(screen.slots[screen.cursor]!);
      const next = CHARSET[(idx + delta + CHARSET.length) % CHARSET.length]!;
      const slotsNext = [...screen.slots];
      slotsNext[screen.cursor] = next;
      screen = { ...screen, slots: slotsNext };
      render();
      return;
    }
    if (e.key === "Enter") {
      const name = normalizePlayerName(screen.slots.join("").replace(/ /g, ""));
      if (name) {
        setCurrentPlayer(name);
        setScreen({ name: "picker" });
      }
      return;
    }
    if (/^[a-zA-Z0-9]$/.test(e.key)) {
      const slotsNext = [...screen.slots];
      slotsNext[screen.cursor] = e.key.toUpperCase();
      screen = {
        name: "name-entry",
        slots: slotsNext,
        cursor: Math.min(5, screen.cursor + 1),
      };
      render();
      return;
    }
    if (e.key === "Backspace" || e.key === " ") {
      const slotsNext = [...screen.slots];
      slotsNext[screen.cursor] = " ";
      screen = {
        ...screen,
        slots: slotsNext,
        cursor:
          e.key === "Backspace" ? Math.max(0, screen.cursor - 1) : screen.cursor,
      };
      render();
    }
    return;
  }

  const inputScreen =
    screen.name === "play"
      ? {
          name: "play" as const,
          choiceCount: currentCard(screen.episode, screen.state)?.choices.length ?? 0,
        }
      : screen.name === "leave"
        ? { name: "leave-dialog" as const }
        : { name: "other" as const };

  const action = keyToAction(inputScreen, e.key);
  if (action.type === "none") return;

  if (screen.name === "play" && action.type === "choose") {
    pickChoice(screen.episode, screen.state, action.index);
    return;
  }
  if (screen.name === "play" && action.type === "leave") {
    setScreen({ name: "leave", episode: screen.episode, state: screen.state });
    return;
  }
  if (screen.name === "leave") {
    if (action.type === "keep") {
      setScreen({ name: "play", episode: screen.episode, state: screen.state });
    } else if (action.type === "save-leave") {
      writeSave(screen.episode.id, screen.state);
      setScreen({ name: "picker" });
    } else if (action.type === "abandon") {
      clearSave(screen.episode.id);
      setScreen({ name: "picker" });
    }
  }
});

installProfilePopups((key) => {
  if (screen.name !== "play" && screen.name !== "briefing" && screen.name !== "fall" && screen.name !== "ending")
    return null;
  const ep = screen.episode;
  const state = "state" in screen ? screen.state : newGame(ep, 1);
  const profile = /^(term|clan):/.test(key) ? vocabProfile(ep, state, key, worldVocab) : buildProfile(ep, state, key);
  if (!profile) return null;
  const art = artOf(ep);
  const [kind, id] = key.split(":");
  const status = profile.status;
  const image =
    key === "you"
      ? playerLookUrl(art, `${getCurrentPlayer() ?? ""}:${ep.id}`)
      : kind === "companion"
        ? companionUrl(art, id!, status)
        : kind === "term"
          ? null
          : leaderUrl(art, id!);
  return { profile, image };
});

installMusicToggle();
render();
void Promise.all(episodes.map(async (e) => arts.set(e.id, await loadArt(e.id)))).then(() => {
  // Never re-render over the attack animation when late art arrives.
  if (screen.name !== "name-entry" && screen.name !== "delete-confirm" && screen.name !== "fall") render();
});
