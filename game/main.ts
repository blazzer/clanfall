import { choiceOrder } from "../engine/choice-order";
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
import { isChoiceArmed, keyToAction } from "./input";
import { meterLabel, speakerLabel } from "./labels";
import {
  clearSave,
  deletePlayer,
  exportPlayerBackup,
  importPlayerBackup,
  getCurrentPlayer,
  listPlayers,
  loadBest,
  loadBestFor,
  loadCollection,
  loadCollectionFor,
  loadLastPlayed,
  loadSave,
  loadSession,
  normalizePlayerName,
  loadPrefs,
  saveBest,
  foundEndingIdsOf,
  inferredStars,
  unlockHistoryCards,
  saveLastPlayed,
  savePrefs,
  saveSession,
  setCurrentPlayer,
  writeSave,
  loadAttempts,
  recordAttempt,
  peekForceHints,
  setForceHints,
  loadBadges,
  loadBadgesFor,
  saveBadges,
  rawEndingIdsOf,
  loadArtStore,
  saveArtStore,
  artStoreRaw,
  loadImageStore,
  saveImageStore,
  imageStoreRaw,
  noteNewEnding,
} from "./storage";
import { verdictFor } from "./verdict";
import { backupFileName, parseBackup, reportText } from "./backup";
import {
  MSG_READY,
  bridgeOriginAllowed,
  bridgeHandoffUrl,
  bridgeRedirectUrl,
  importAlreadyHandled,
  isCanonicalHost,
  isFromBridge,
  markImportHandled,
  parseMigratePayload,
  stripMigrateParams,
  type MigrateImportResult,
} from "./migrate";
import {
  adminEpisodeHtml,
  adminListHtml,
  approveMessage,
  changesMessage,
  type AdminEntry,
  type AdminFilter,
  type RawManifest,
} from "./admin";
import { renderRosterStrip, companionStatus, renderFates, companionToll } from "./roster";
import { explainCard, storySoFar } from "./explain";
import { aboutHtml } from "./about";
import { DEFAULT_RECORDS_VIEW, recordFromRun, recordsCompareHtml, recordsExportPayload, recordsShell, type RecordsSort, type RecordsView } from "./records";
import { countedEndings, endingsAlbumHtml } from "./endings-album";
import { cardsForEpisode, cardById, historyCardBodyHtml } from "./history-cards";
import { meterChanges } from "./meter-delta";
import { buildQuiz, gradeQuiz, type Quiz } from "./who-quiz";
import { historyNameProfile, historyNameTerms, revealHistoryHtml } from "./reveal-layout";
import { hintLevel, hintMarkup, meterAlarms, type HintLevel } from "./hints";
import { collapseReviewHtml, suggestRecovery } from "./collapse-review";
import { endingRecoveryHtml } from "./ending-actions";
import { installMusicToggle, setMusic, type Mood } from "./music";
import { attackScene } from "./attack";
import { attackHtml, runAttack } from "./attack-screen";
import { playSfx } from "./sfx";
import {
  EMPTY_ART,
  collapseUrls,
  companionUrl,
  setArtOverride,
  withoutOverride,
  endingUrl,
  resolveEndingUrl,
  keyArtUrl,
  playSceneUrl,
  leaderUrl,
  loadArt,
  playerLookUrl,
  roleUrl,
  type Art,
  type Status,
} from "./art";
import { buildProfile } from "./profiles";
import { EPISODE_SLOTS, layoutPicker, tagline, winEndingId, type PickerProgress } from "./episodes";
import { WorldVocabSchema } from "../schema/vocabulary";
import { makeMatcher, vocabProfile, vocabTerms } from "./vocab";
import { applyVocab } from "./vocab-dom";
import { VOCAB_SCOPE } from "./vocab-scope";
import { replayToTurn } from "./replay";
import { playStatusHtml } from "./last-chance";
import { allBadges, badgesInStory, evaluateBadges, type BadgeState, type Wave } from "./achievements";
import { badgesHtml, newBadgesHtml } from "./badges-view";
import { showcaseHtml, showcaseRows } from "./showcase";
import wavesData from "../episodes/waves.json";
import { outcomeHtml, outcomeOf } from "./outcome";
import { askPin } from "./pin-dialog";
import { mountStudio, pictureDataUrl, type BuiltinArt, type StudioStory } from "./studio";
import { imageFor, type ImageStore } from "./image-art";
import { pictureFor, type ArtStore } from "./pixel-art";
import { checkPin, clearPin, getPin, setPin } from "./pin";
import { continueTurnLabel, playTurnLabel } from "./turn-label";
import { RULES } from "./rules";
import { UpcomingListSchema, type Upcoming } from "../schema/upcoming";
import { FacetsSchema } from "../schema/facets";
import { KIND_HINT, KIND_LABEL, KINDS, NO_FILTER, STRAINS, matches, type Filter } from "./facets";
import { installProfilePopups } from "./popup";
import { drawCreature } from "./sprites/draw";
import { drawDen } from "./sprites/den";
import { drawPixelText } from "./sprites/font";
import type { Role } from "./sprites/masks";
import type { Choice } from "../schema/episode";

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
  | { name: "delete-confirm"; target: string; heldMs: number }
  | { name: "about" }
  | { name: "records" }
  | { name: "studio" }
  | { name: "admin"; filter: AdminFilter }
  | { name: "admin-episode"; id: string };

const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ";
const HOLD_MS = 1200;

const episodeModules = import.meta.glob("../episodes/approved/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

/**
 * Draft episodes (episodes/draft/, review.status "draft") are play-test only: they load in the dev server when
 * the URL has `?draft-episodes`, and are never bundled into a production build (the glob is behind DEV, which
 * Vite replaces with `false` and tree-shakes). They stay drafts until Stan approves them.
 */
const draftModules: Record<string, unknown> = import.meta.env.DEV
  ? (import.meta.glob("../episodes/draft/*.json", { eager: true, import: "default" }) as Record<string, unknown>)
  : {};
const showDrafts =
  import.meta.env.DEV && new URLSearchParams(globalThis.location?.search ?? "").has("draft-episodes");

const episodes: Episode[] = [
  ...Object.values(episodeModules)
    .map((raw) => EpisodeSchema.parse(raw))
    .filter((ep) => ep.review.status === "approved"),
  ...(showDrafts
    ? Object.values(draftModules).flatMap((raw) => {
        const r = EpisodeSchema.safeParse(raw);
        return r.success ? [r.data] : [];
      })
    : []),
]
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
let prevPlayMeters: Record<MeterKey, number> | null = null;
let prevPlayEpisode: string | null = null;
/** Set after a successful github.io → clanfall.cc handoff (shown once on Who/picker). */
let migrateNotice: string | null = null;

function migrateBannerHtml(): string {
  if (!migrateNotice) return "";
  return `<p class="migrate-banner" role="status">${migrateNotice}</p>`;
}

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


function prefersReducedMotion(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

function renderMeters(ep: Episode, state: GameState): string {
  const pips = affectedMeters(ep, state);
  const order: MeterKey[] = ["food", "unity", "strength", "honor"];
  const alarm = new Map(meterAlarms(state.meters).map((a) => [a.key, a.level]));
  const sameRun = prevPlayEpisode === ep.id && prevPlayMeters;
  const reduced = prefersReducedMotion();
  return `<div class="meters">${order
    .map((k) => {
      const v = state.meters[k];
      const from = !reduced && sameRun ? prevPlayMeters![k] : v;
      const level = alarm.get(k);
      const cls = level ? ` meter-${level}` : "";
      return `<div class="meter${cls}" data-meter="${k}" data-to="${v}">
        <div class="label">${meterLabel(k)}</div>
        <div class="bar">
          <div class="fill" style="width:${from}%"></div>
          <div class="pip ${pips.has(k) ? "on" : ""}" style="left:calc(${from}% - 3px)"></div>
        </div>
      </div>`;
    })
    .join("")}</div>`;
}

/** After a choice, a small ▲/▼ pops up on each meter that moved. Direction only, never exact numbers. */
function showMeterDeltas(prev: Record<MeterKey, number> | null, next: Record<MeterKey, number>): void {
  for (const ch of meterChanges(prev, next)) {
    const el = app.querySelector<HTMLElement>(`.meter[data-meter="${ch.key}"]`);
    if (!el) continue;
    const tag = document.createElement("span");
    tag.className = `meter-delta ${ch.dir}`;
    tag.textContent = ch.dir === "up" ? "▲" : "▼";
    tag.setAttribute("aria-label", `${meterLabel(ch.key)} went ${ch.dir}`);
    el.appendChild(tag);
    el.classList.add(ch.dir === "up" ? "pulse-up" : "pulse-down");
    window.setTimeout(() => {
      tag.remove();
      el.classList.remove("pulse-up", "pulse-down");
    }, 1600);
  }
}

function animateMeters(ep: Episode, state: GameState): void {
  const sameRun = prevPlayEpisode === ep.id && prevPlayMeters;
  const changed =
    sameRun &&
    (["food", "unity", "strength", "honor"] as MeterKey[]).some((k) => prevPlayMeters![k] !== state.meters[k]);
  if (changed && !prefersReducedMotion()) {
    requestAnimationFrame(() => {
      app.querySelectorAll<HTMLElement>(".meter[data-to]").forEach((el) => {
        const v = el.dataset.to;
        const fill = el.querySelector<HTMLElement>(".fill");
        const pip = el.querySelector<HTMLElement>(".pip");
        if (fill && v !== undefined) fill.style.width = `${v}%`;
        if (pip && v !== undefined) pip.style.left = `calc(${v}% - 3px)`;
      });
    });
    playSfx("tick");
  }
  showMeterDeltas(prevPlayEpisode === ep.id ? prevPlayMeters : null, state.meters);
  prevPlayMeters = { ...state.meters };
  prevPlayEpisode = ep.id;
}


function episodeSummaries() {
  return episodes.map((ep) => ({
    id: ep.id,
    title: ep.title,
    tutorial: ep.tutorial,
    endingCount: countedEndings(ep.endings).length,
  }));
}

function quizHtml(quiz: Quiz): string {
  return `<section class="who-quiz">
    <h3>Who was who? Match each cat to the real story.</h3>
    ${quiz.items
      .map(
        (it) => `<div class="quiz-row" data-key="${it.key}">
          <span class="quiz-name">${it.name}</span>
          <select aria-label="Who was ${it.name}?"><option value="">Pick one…</option>${quiz.options
            .map((o) => `<option value="${o.replace(/"/g, "&quot;")}">${o}</option>`)
            .join("")}</select>
          <span class="quiz-mark" aria-live="polite"></span>
        </div>`,
      )
      .join("")}
    <div class="actions"><button data-quiz-check="1">Check my answers</button></div>
    <p class="quiz-score" aria-live="polite"></p>
  </section>`;
}

function bindQuiz(quiz: Quiz): void {
  const root = app.querySelector<HTMLElement>(".who-quiz")!;
  root.querySelector<HTMLButtonElement>("[data-quiz-check]")!.onclick = () => {
    const picks: Record<string, string> = {};
    root.querySelectorAll<HTMLElement>(".quiz-row").forEach((row) => {
      picks[row.dataset.key!] = row.querySelector<HTMLSelectElement>("select")!.value;
    });
    const res = gradeQuiz(quiz, picks);
    root.querySelectorAll<HTMLElement>(".quiz-row").forEach((row) => {
      const ok = res.correct.includes(row.dataset.key!);
      const item = quiz.items.find((i) => i.key === row.dataset.key)!;
      row.classList.toggle("right", ok);
      row.classList.toggle("wrong", !ok);
      row.querySelector<HTMLElement>(".quiz-mark")!.textContent = ok ? "✓" : `✗ it was ${item.answer}`;
    });
    root.querySelector<HTMLElement>(".quiz-score")!.textContent =
      res.score === res.total
        ? `${res.score} of ${res.total}. You know your history!`
        : `${res.score} of ${res.total}. Now you know the rest.`;
    app.querySelector<HTMLElement>(".reveal-maps")?.removeAttribute("hidden");
    if (res.score === res.total) playSfx("tick");
  };
}

function revealCollectionHtml(ep: Episode): string {
  const fresh = unlockHistoryCards(cardsForEpisode(ep).map((c) => c.id));
  if (fresh.length) {
    const n = fresh.length;
    return `<p class="card-unlock">You collected ${n} history card${n === 1 ? "" : "s"}. Find them in Records whenever you like.</p>`;
  }
  return `<p class="card-unlock">These history cards are in your collection. Find them in Records whenever you like.</p>`;
}

/** Saves one profile's progress as a file the player keeps (restorable, unlike the read-only records copy). */
function downloadBackup(name: string): void {
  const backup = exportPlayerBackup(name);
  if (!backup) return;
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFileName(backup);
  a.click();
  URL.revokeObjectURL(url);
}

/** Opens a file picker, validates the chosen backup, and merges it into `target` (or the file's own profile). */
function restoreBackupFlow(target: string | null, done: (msg: string, ok: boolean, player: string | null) => void): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    const parsed = parseBackup(await file.text(), normalizePlayerName);
    if (!parsed.ok) return done(parsed.error, false, null);
    const into = target ?? parsed.backup.player;
    const report = importPlayerBackup(parsed.backup, into);
    if (!report) return done("Could not restore that file here.", false, null);
    done(`Restored into ${into}: ${reportText(report)}.`, true, into);
  };
  input.click();
}

function downloadRecords(): void {
  const players = listPlayers();
  const payload = recordsExportPayload(
    players,
    episodeSummaries(),
    loadBestFor,
    (name) => loadCollectionFor(name).historyCardIds,
    new Date().toISOString(),
  );
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "clanfall-records.json";
  a.click();
  URL.revokeObjectURL(url);
}

let recordsAnchor: string | null = null;
/** The Best runs filter and sort, kept while the page is open. */
let recordsView: RecordsView = { ...DEFAULT_RECORDS_VIEW };

/** The picture on an episode's row in Best runs: the same art as its tile on the home screen. */
function episodeCoverUrl(id: string): string | null {
  const ep = episodes.find((e) => e.id === id);
  if (!ep) return null;
  const art = artOf(ep);
  const win = winEndingId(ep);
  return (win ? endingUrl(art, win) : null) ?? keyArtUrl(art);
}

/** One story's endings (with the ones that do not count), history cards and badges. */
function openStoryDetail(id: string, player: string | null = null): void {
  const ep = episodes.find((e) => e.id === id);
  if (!ep) return;
  const me = getCurrentPlayer();
  const mine = !player || player === me;
  const cover = episodeCoverUrl(id);
  const pic = cover ? `<img class="story-pic" src="${cover}" alt="" width="160" height="90">` : "";
  showModal(`${ep.title} · ${mine ? "you" : player}`, `${pic}${albumHtmlFor([ep], true, mine ? null : player)}`, false);
}

function bindRecordsScreen(): void {
  const player = getCurrentPlayer();
  if (!player) {
    setScreen({ name: "who" });
    return;
  }
  const compare = recordsCompareHtml(player, listPlayers(), episodeSummaries(), loadBestFor, { view: recordsView, coverFor: episodeCoverUrl, tutorialId: episodes.find((e) => e.tutorial)?.id });
  app.innerHTML = `${bgLayer()}${narrow()}<div class="screen desktop-only records-screen">
      ${switchPlayerBar()}
      ${recordsShell(player, badgesHtml(WAVES, (refreshBadges(), loadBadges())), compare)}
      <section class="records-section backup-box" id="records-backup">
        <h2>Back up ${player}</h2>
        <p>Save your progress as a file. If this profile is ever deleted or overwritten, restore it from the file. Restoring only adds or improves progress, it never lowers it.</p>
        <div class="actions">
          <button data-backup-download="1">Download my backup</button>
          <button class="secondary" data-backup-restore="1">Restore from a file</button>
        </div>
        <p class="backup-msg" aria-live="polite"></p>
      </section>
      <div class="actions">
        <button data-back="1">Back to episodes</button>
      </div>
    </div>`;
  app.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => setScreen({ name: "picker" });
  if (recordsAnchor) {
    document.getElementById(recordsAnchor)?.scrollIntoView();
    recordsAnchor = null;
  }
  const rerender = () => {
    const y = window.scrollY;
    bindRecordsScreen();
    window.scrollTo(0, y);
  };
  const playBtn = app.querySelector<HTMLButtonElement>("[data-play-tutorial]");
  if (playBtn) {
    playBtn.onclick = () => {
      const ep = episodes.find((e) => e.id === playBtn.dataset.playTutorial);
      if (ep) beginEpisode(ep);
    };
  }
  const playedBox = app.querySelector<HTMLInputElement>("#rec-played");
  if (playedBox) {
    playedBox.onchange = () => {
      recordsView = { ...recordsView, playedOnly: playedBox.checked };
      rerender();
    };
  }
  const sortSel = app.querySelector<HTMLSelectElement>("#rec-sort");
  if (sortSel) {
    sortSel.onchange = () => {
      recordsView = { ...recordsView, sort: sortSel.value as RecordsSort };
      rerender();
    };
  }
  app.querySelectorAll<HTMLElement>("tr[data-story-open]").forEach((row) => {
    row.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openStoryDetail(row.dataset.storyOpen!);
      }
    };
  });
  app.querySelectorAll<HTMLElement>("[data-story-open]").forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      openStoryDetail(el.dataset.storyOpen!, el.dataset.storyPlayer ?? null);
    };
  });
  const sw = app.querySelector<HTMLButtonElement>("[data-switch]");
  if (sw) {
    sw.onclick = () => {
      setCurrentPlayer(null);
      setScreen({ name: "who" });
    };
  }
  const exp = app.querySelector<HTMLButtonElement>("[data-export-records]");
  if (exp) exp.onclick = () => downloadRecords();
  app.querySelector<HTMLButtonElement>("[data-backup-download]")!.onclick = () => downloadBackup(player);
  app.querySelector<HTMLButtonElement>("[data-backup-restore]")!.onclick = () =>
    restoreBackupFlow(player, (msg, ok) => {
      if (ok) setScreen({ name: "records" });
      const el = app.querySelector<HTMLElement>(".backup-msg");
      if (el) el.textContent = msg;
    });
}

function switchPlayerBar(): string {
  const name = getCurrentPlayer() ?? "?";
  return `<div class="player-bar">Playing as <strong>${name}</strong>
    <button class="secondary small" data-home="1">Home</button>
    <button class="secondary small" data-records="1">Records</button>
    <button class="secondary small" data-studio="1">Art studio</button>
    <button class="secondary small" data-about="1">About</button>
    <button class="secondary small" data-pin="1">${getPin(localStorage, name) ? "Change PIN" : "Set PIN"}</button>
    <button class="secondary small" data-switch="1">Switch player</button>
  </div>`;
}


/** Asks for the profile's PIN. True when there is none or the right one was entered. */
async function verifyPin(name: string): Promise<boolean> {
  if (!getPin(localStorage, name)) return true;
  const r = await askPin({
    title: `PIN for ${name}`,
    check: (p) => (checkPin(localStorage, name, p) ? null : "Wrong PIN."),
  });
  return typeof r === "string" && r !== "skip";
}

/** Two entries must match. Returns the new PIN or null when cancelled. */
async function chooseNewPin(name: string, skip: boolean): Promise<string | "skip" | null> {
  const first = await askPin({ title: `New PIN for ${name}`, hint: "4 digits. Only you should know it.", skip });
  if (first === null || first === "skip") return first;
  const again = await askPin({
    title: "Type it again",
    check: (p) => (p === first ? null : "Those did not match. Try again."),
  });
  return again === null || again === "skip" ? null : again;
}

/** Opening a profile: ask for its PIN, or offer to set one (skippable, asked again next time). */
async function enterProfile(name: string): Promise<void> {
  if (getPin(localStorage, name)) {
    if (!(await verifyPin(name))) return;
  } else {
    const fresh = await chooseNewPin(name, true);
    if (fresh === null) return;
    if (fresh !== "skip") setPin(localStorage, name, fresh);
  }
  setCurrentPlayer(name);
  setScreen({ name: "picker" });
}

/** The PIN button in the top bar: set, change (needs the current one) or remove. */
async function managePin(): Promise<void> {
  const name = getCurrentPlayer();
  if (!name) return;
  if (getPin(localStorage, name)) {
    if (!(await verifyPin(name))) return;
    const r = await askPin({
      title: "Change or remove PIN",
      hint: "Enter a new PIN to change it, or press Remove to go without one.",
      skip: true,
      skipLabel: "Remove PIN",
    });
    if (r === "skip") {
      clearPin(localStorage, name);
    } else if (r !== null) {
      const again = await askPin({ title: "Type it again", check: (p) => (p === r ? null : "Those did not match.") });
      if (again !== null && again !== "skip") setPin(localStorage, name, again);
    }
  } else {
    const fresh = await chooseNewPin(name, false);
    if (fresh !== null && fresh !== "skip") setPin(localStorage, name, fresh);
  }
  render();
}

function beginEpisode(ep: Episode): void {
  clearSave(ep.id);
  endingRecorded = false;
  newBadgeIds = [];
  setScreen({ name: "briefing", episode: ep });
}

let forceHintsThisRun = false;
let runHintLevel: HintLevel = "full";

function currentHintLevel(episodeId: string): HintLevel {
  try {
    return hintLevel(loadPrefs().hints, loadAttempts(episodeId), forceHintsThisRun);
  } catch {
    return "full";
  }
}

function bindSettings(root: HTMLElement): void {
  const prefs = loadPrefs();
  const locked = [...root.querySelectorAll<HTMLInputElement>("[data-diff]")].some((el) => el.disabled);
  root.querySelectorAll<HTMLInputElement>("[data-diff]").forEach((el) => {
    // Tutorial radios are disabled and must stay on Easy; prefs.difficulty may be Normal.
    el.checked = locked ? el.value === "easy" : el.value === prefs.difficulty;
    if (locked) return;
    el.onchange = () => {
      if (el.checked) savePrefs({ ...loadPrefs(), difficulty: el.value === "easy" ? "easy" : "normal" });
    };
  });
  const hints = root.querySelector<HTMLSelectElement>("[data-hints]");
  if (hints) {
    hints.value = prefs.hints;
    hints.onchange = () => {
      const v = hints.value;
      savePrefs({ ...loadPrefs(), hints: v === "on" || v === "off" ? v : "auto" });
    };
  }
}

function settingsBar(opts?: { lockEasy?: boolean }): string {
  const lock = opts?.lockEasy
    ? `<p class="setting-note">The tutorial always plays in Easy mode.</p>`
    : "";
  return `<div class="play-settings">
      <fieldset>
        <legend>Difficulty</legend>
        <label><input type="radio" name="diff" data-diff value="easy"${opts?.lockEasy ? " checked disabled" : ""}> Easy — rewind and a last chance if a meter almost runs out</label>
        <label><input type="radio" name="diff" data-diff value="normal"${opts?.lockEasy ? " disabled" : ""}> Normal — no mid-game rewind</label>
      </fieldset>
      <label class="hints-pref">Hints
        <select data-hints>
          <option value="auto">Auto — more on your first try</option>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </label>
      ${lock}
    </div>`;
}

function startPlay(ep: Episode): void {
  const seed = (Date.now() ^ 0x9e3779b9) >>> 0;
  const prefs = loadPrefs();
  forceHintsThisRun = peekForceHints() === ep.id;
  setForceHints(null);
  runHintLevel = currentHintLevel(ep.id);
  const difficulty =
    ep.tutorial || prefs.difficulty === "easy" ? "easy" : "normal";
  const state = newGame(ep, seed, { difficulty });
  writeSave(ep.id, state);
  endingRecorded = false;
  newBadgeIds = [];
  setScreen({ name: "play", episode: ep, state });
}

const factionName = (ep: Episode, id: string): string =>
  ep.factions.find((f) => f.id === id)?.name ?? id;
const companionName = (ep: Episode, id: string): string =>
  ep.companions?.find((c) => c.id === id)?.name ?? id;

function choiceLabel(
  ch: Choice,
  i: number,
  ep: Episode,
  level: HintLevel,
  difficulty: "easy" | "normal" = "normal",
): string {
  return `<kbd>${i + 1}</kbd> ${ch.label} ${hintMarkup(ch.effects, ep, level, { difficulty })}`;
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

const WAVES: Wave[] = wavesData.waves;

/** Badges the player earned in the run that just ended (shown on the ending screen). */
let newBadgeIds: string[] = [];

/** Re-checks badges against saved progress (and the finished run, if any), saves them, returns the new ones. */
function refreshBadges(run?: { ep: Episode; state: GameState }): string[] {
  if (!getCurrentPlayer()) return [];
  const prev = loadBadges();
  const approved = episodes.filter((e) => e.review.status === "approved");
  const { state, fresh } = evaluateBadges({
    waves: WAVES,
    progress: approved.map((ep) => {
      const rec = loadBest(ep.id);
      return { ep, found: foundEndingIdsOf(rec), foundRaw: rawEndingIdsOf(rec) };
    }),
    prev,
    run,
    now: new Date().toISOString(),
  });
  if (fresh.length || run || JSON.stringify(state) !== JSON.stringify(prev)) saveBadges(state);
  return fresh;
}

function recordEnding(ep: Episode, state: GameState): void {
  if (endingRecorded) return;
  endingRecorded = true;
  const before = foundEndingIdsOf(loadBest(ep.id));
  saveBest(ep.id, recordFromRun(ep, state));
  if (state.endingId && !before.includes(state.endingId) && foundEndingIdsOf(loadBest(ep.id)).includes(state.endingId)) {
    noteNewEnding(ep.id, state.endingId);
  }
  recordAttempt(ep.id);
  newBadgeIds = refreshBadges({ ep, state });
}

/** The turn just played, so the next screen can say what the choice did (also on phones, where the meters scroll away). */
let lastOutcome: { episodeId: string; turn: number; html: string } | null = null;

function pickChoice(ep: Episode, state: GameState, i: number): void {
  const next = choose(ep, state, i);
  const chosen = state.currentCardId ? currentCard(ep, state)?.choices[i] : undefined;
  lastOutcome = chosen ? { episodeId: ep.id, turn: next.turn, html: outcomeHtml(outcomeOf(ep, state, next, chosen)) } : null;
  afterChoice(ep, next);
}

function narrow(): string {
  return `<div class="narrow"><p>Please play on a computer<br/>(at least 1024×640).</p></div>`;
}

/**
 * DEV-only admin mode (game/admin.ts): lists every episode, approved or draft, and shows all its art and text
 * without playing. Read-only; approvals are run by the assistant on Stan's word. Not in production builds.
 */
let adminEntries: AdminEntry[] | null = null;
async function loadAdminEntries(): Promise<AdminEntry[]> {
  if (adminEntries) return adminEntries;
  const base = import.meta.env.BASE_URL ?? "./";
  const raw = async (id: string): Promise<RawManifest | null> => {
    try {
      const r = await fetch(`${base}art/${id}/manifest.json`, { cache: "no-cache" });
      return r.ok ? ((await r.json()) as RawManifest) : null;
    } catch {
      return null;
    }
  };
  const shared = await raw("shared");
  const parsed = [...Object.values(episodeModules), ...Object.values(draftModules)].flatMap((m) => {
    const r = EpisodeSchema.safeParse(m);
    return r.success ? [r.data] : [];
  });
  adminEntries = await Promise.all(
    parsed.map(async (episode) => ({ episode, art: { episode: await raw(episode.id), shared, base } })),
  );
  return adminEntries;
}

const adminNoteKey = (id: string) => `clanfall-admin-notes:${id}`;
const adminNotes = (id: string) => {
  try {
    return localStorage.getItem(adminNoteKey(id)) ?? "";
  } catch {
    return "";
  }
};

function renderAdmin(): void {
  const sc = screen;
  app.innerHTML = `<div class="screen admin-screen"><p class="adm-lede">Loading episodes…</p></div>`;
  void loadAdminEntries().then((entries) => {
    if (screen !== sc) return;
    const host = (html: string) => {
      app.innerHTML = `<div class="screen admin-screen">${html}</div>`;
    };
    if (sc.name === "admin") {
      host(adminListHtml(entries, sc.filter));
      app.querySelectorAll<HTMLElement>("[data-adm-filter]").forEach((b) => {
        b.onclick = () => setScreen({ name: "admin", filter: b.dataset.admFilter as AdminFilter });
      });
      app.querySelectorAll<HTMLElement>("[data-adm-open]").forEach((b) => {
        b.onclick = () => {
          setScreen({ name: "admin-episode", id: b.dataset.admOpen! });
          window.scrollTo(0, 0);
        };
      });
      return;
    }
    if (sc.name !== "admin-episode") return;
    const entry = entries.find((e) => e.episode.id === sc.id);
    if (!entry) return host(`<p>Unknown episode.</p><button data-adm-back="1">Back</button>`);
    host(adminEpisodeHtml(entry, adminNotes(sc.id)));
    app.querySelectorAll<HTMLElement>("[data-adm-back]").forEach((b) => {
      b.onclick = () => setScreen({ name: "admin", filter: "all" });
    });
    const box = app.querySelector<HTMLTextAreaElement>("[data-adm-notes]")!;
    box.oninput = () => {
      try {
        localStorage.setItem(adminNoteKey(sc.id), box.value);
      } catch {
        /* notes are a convenience only */
      }
    };
    app.querySelectorAll<HTMLElement>("[data-adm-flag]").forEach((b) => {
      b.onclick = () => {
        box.value = `${box.value}${box.value && !box.value.endsWith("\n") ? "\n" : ""}[${b.dataset.admFlag}] `;
        box.focus();
        box.oninput?.(new Event("input"));
      };
    });
    app.querySelectorAll<HTMLElement>("[data-adm-copy]").forEach((b) => {
      b.onclick = async () => {
        const text = b.dataset.admCopy === "approve" ? approveMessage(entry.episode, entry.art) : changesMessage(entry.episode, box.value);
        let ok = true;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          ok = false;
        }
        app.querySelector<HTMLElement>(".adm-copied")!.textContent = ok ? "Copied. Paste it to the assistant." : "Could not copy; select this text:\n" + text;
      };
    });
  });
}

function installAdminToggle(): void {
  const bar = document.createElement("div");
  bar.className = "adm-bar";
  const sync = () => {
    const on = screen.name === "admin" || screen.name === "admin-episode";
    bar.innerHTML = `<label><input type="checkbox" ${on ? "checked" : ""}/> Admin mode <span>(dev only)</span></label>`;
    bar.querySelector("input")!.onchange = (e) => {
      if ((e.target as HTMLInputElement).checked) setScreen({ name: "admin", filter: "all" });
      else setScreen(getCurrentPlayer() ? { name: "picker" } : { name: "who" });
    };
  };
  sync();
  document.body.prepend(bar);
  new MutationObserver(sync).observe(document.getElementById("app")!, { childList: true });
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

/** The endings collection (found ones named and pictured, the rest as spoiler-free teasers) for some episodes. */
function albumHtmlFor(eps: Episode[], compact = false, player: string | null = null): string {
  const who = player ?? getCurrentPlayer() ?? "";
  const mine = !player || player === getCurrentPlayer();
  const bestOf = (id: string) => (mine ? loadBest(id) : loadBestFor(who, id));
  return endingsAlbumHtml(eps, (id) => foundEndingIdsOf(bestOf(id)), {
    compact,
    artFor: (id, endingId, collapseMeter) => {
      const ep = episodes.find((e) => e.id === id);
      if (!ep) return null;
      const ending = ep.endings.find((e) => e.id === endingId) ?? { id: endingId, collapseMeter };
      return resolveEndingUrl(artOf(ep), ending, ep.endings);
    },
    reachFor: (id) => episodes.find((e) => e.id === id)?.computed?.stats.endingReachCounts,
    rawFoundFor: (id) => rawEndingIdsOf(bestOf(id)),
    cardsFor: (id) => {
      const have = new Set((mine ? loadCollection() : loadCollectionFor(who)).historyCardIds);
      const ep = episodes.find((e) => e.id === id);
      return ep ? cardsForEpisode(ep).filter((c) => have.has(c.id)).map((c) => ({ id: c.id, title: c.title, kicker: c.kicker })) : [];
    },
    badgesFor: (id) => {
      const defs = allBadges(WAVES);
      return badgesInStory(badgesOf(who, mine), id).map((b) => ({ icon: defs.find((d) => d.id === b)?.icon ?? "", name: defs.find((d) => d.id === b)?.name ?? b }));
    },
  });
}

/** A profile's badges, with the ones its saved records imply (a sibling's are only read, never saved). */
function badgesOf(player: string, mine: boolean): BadgeState {
  if (mine) return loadBadges();
  return evaluateBadges({
    waves: WAVES,
    progress: episodes
      .filter((e) => e.review.status === "approved")
      .map((ep) => {
        const rec = loadBestFor(player, ep.id);
        return { ep, found: foundEndingIdsOf(rec), foundRaw: rawEndingIdsOf(rec) };
      }),
    prev: loadBadgesFor(player),
    now: new Date().toISOString(),
  }).state;
}

/** A found ending opened from the collection: its full picture and text, as on the ending screen. */
function endingDetailHtml(ep: Episode, endingId: string): string {
  const ending = ep.endings.find((e) => e.id === endingId);
  if (!ending) return "";
  const u = resolveEndingUrl(artOf(ep), ending, ep.endings);
  return `${u ? `<img class="ending-art" src="${u}" alt="">` : ""}
    <h2 class="ending-name">${ending.title}</h2>
    <p class="vscope">${ending.text}</p>`;
}

/** Yes/no question in a modal. Resolves true only when the explicit "yes" button is pressed; Cancel, Escape or clicking outside is no. */
function confirmModal(title: string, body: string, yes: string): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "modal-back";
    el.innerHTML = `<div class="modal" role="alertdialog" aria-label="${title}">
      <h2>${title}</h2><p>${body}</p>
      <div class="actions"><button class="secondary" data-no="1">Cancel</button><button class="danger" data-yes="1">${yes}</button></div></div>`;
    const done = (v: boolean) => {
      window.removeEventListener("keydown", onKey, true);
      el.remove();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        done(false);
      }
    };
    el.onclick = (e) => {
      if (e.target === el) done(false);
    };
    el.querySelector<HTMLButtonElement>("[data-no]")!.onclick = () => done(false);
    el.querySelector<HTMLButtonElement>("[data-yes]")!.onclick = () => done(true);
    window.addEventListener("keydown", onKey, true);
    document.body.appendChild(el);
    el.querySelector<HTMLButtonElement>("[data-no]")!.focus();
  });
}

/** Player pictures (art studio) take over a character's portrait for the current profile. Cached until the stored art changes. */
let artCache: { player: string; raw: string | null; imgRaw: string | null; store: ArtStore; images: ImageStore } | null = null;
setArtOverride((epId, key) => {
  const player = getCurrentPlayer();
  if (!player) return null;
  const raw = artStoreRaw();
  const imgRaw = imageStoreRaw();
  if (!artCache || artCache.player !== player || artCache.raw !== raw || artCache.imgRaw !== imgRaw)
    artCache = { player, raw, imgRaw, store: loadArtStore(), images: loadImageStore() };
  // An imported picture (a GIF data URL, drawn smooth) wins over a pixel picture if a backup ever left both on one character.
  const img = imageFor(artCache.images, epId, key);
  if (img) return img.url;
  const pic = pictureFor(artCache.store, epId, key);
  return pic ? pictureDataUrl(pic) : null;
});

/** The generated (built-in) art of one story's characters, for starting a picture from. */
async function studioBuiltins(storyId: string): Promise<BuiltinArt[]> {
  const ep = episodes.find((e) => e.id === storyId);
  if (!ep) return [];
  const art = arts.get(ep.id) ?? (await loadArt(ep.id));
  const out: BuiltinArt[] = [];
  withoutOverride(() => {
    const you = playerLookUrl(art, `${getCurrentPlayer() ?? ""}:${ep.id}`);
    if (you) out.push({ key: "you", label: "You", url: you });
    for (const c of ep.companions ?? []) {
      const u = companionUrl(art, c.id, "alive");
      if (u) out.push({ key: `companion:${c.id}`, label: c.name, url: u });
    }
    for (const f of ep.factions) {
      const u = f.leader ? leaderUrl(art, f.id) : null;
      if (u && f.leader) out.push({ key: `leader:${f.id}`, label: `${f.leader.name} (${f.name})`, url: u });
    }
  });
  return out;
}

function studioStories(): StudioStory[] {
  return episodes
    .filter((e) => e.review.status === "approved")
    .map((ep) => ({
      id: ep.id,
      title: ep.title,
      characters: [
        { key: "you", label: "You" },
        ...(ep.companions ?? []).map((c) => ({ key: `companion:${c.id}`, label: c.name })),
        ...ep.factions.filter((f) => f.leader).map((f) => ({ key: `leader:${f.id}`, label: `${f.leader!.name} (${f.name})` })),
      ],
    }));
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
  return arts.get(ep.id) ?? { ...EMPTY_ART, episodeId: ep.id };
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

/** Underline vocabulary in the story text of the current screen. Choice cards stay plain. */
function linkVocabulary(root: ParentNode = app, scope = VOCAB_SCOPE): void {
  if (!("episode" in screen)) return;
  applyVocab(root, scope, makeMatcher(vocabTerms(screen.episode, worldVocab)));
  if (screen.name === "reveal") {
    applyVocab(root, ".reveal-lede, .reveal-history, .reveal-timeline, .reveal-map", makeMatcher(historyNameTerms(screen.episode)));
  }
}

function render(): void {
  renderScreen();
  linkVocabulary();
}

function renderScreen(): void {
  if (screen.name !== "play") {
    prevPlayMeters = null;
    prevPlayEpisode = null;
  }
  const m = moodFor(screen);
  setMusic(m.id, m.mood);
  if (screen.name === "who") {
    const players = listPlayers();
    app.innerHTML = `${bgLayer()}${narrow()}<div class="screen desktop-only">
      <canvas id="title-font" height="24"></canvas>
      <h1>Who is playing?</h1>
      ${migrateBannerHtml()}
      <div class="tile-grid">
        ${players
          .map(
            (n) =>
              `<button class="tile player-tile" data-pick="${n}"><strong>${n}</strong></button>`,
          )
          .join("")}
        <button class="tile" data-new="1"><strong>New player</strong></button>
      </div>
      <p class="hint"><button class="secondary small" data-restore-file="1">Restore a profile from a backup file</button> <span class="backup-msg" aria-live="polite"></span></p>
      ${
        isCanonicalHost(location.hostname)
          ? `<p class="hint migrate-check"><a href="${bridgeHandoffUrl(location.origin)}" data-bridge-check="1">Don't see your clan here?</a> Check the old site for leftovers (safe merge — never lowers progress).</p>`
          : ""
      }
      ${
        players.length
          ? `<p class="hint">Hold Delete to remove a profile.</p>
             <div class="tile-grid delete-row">
               ${players
                 .map(
                   (n) =>
                     `<button class="secondary small" data-backup-of="${n}">Back up ${n}</button> <button class="secondary small" data-del="${n}">Delete ${n}</button>`,
                 )
                 .join("")}
             </div>`
          : ""
      }
    </div>`;
    const title = app.querySelector<HTMLCanvasElement>("#title-font");
    if (title) drawPixelText(title, "CLANFALL", "#e8e3c8", 4);
    app.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((btn) => {
      btn.onclick = () => void enterProfile(btn.dataset.pick!);
    });
    app.querySelector<HTMLButtonElement>("[data-new]")!.onclick = () => {
      setScreen({ name: "name-entry", slots: ["A", "A", "A", " ", " ", " "], cursor: 0 });
    };
    app.querySelectorAll<HTMLButtonElement>("[data-backup-of]").forEach((b) => {
      b.onclick = async () => {
        if (await verifyPin(b.dataset.backupOf!)) downloadBackup(b.dataset.backupOf!);
      };
    });
    app.querySelector<HTMLButtonElement>("[data-restore-file]")!.onclick = () =>
      restoreBackupFlow(null, (msg, ok, player) => {
        if (ok && player) {
          setCurrentPlayer(player);
          setScreen({ name: "picker" });
          return;
        }
        const el = app.querySelector<HTMLElement>(".backup-msg");
        if (el) el.textContent = msg;
      });
    app.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((btn) => {
      const target = btn.dataset.del!;
      btn.onclick = async () => {
        if (await verifyPin(target)) setScreen({ name: "delete-confirm", target, heldMs: 0 });
      };
    });
    return;
  }

  if (screen.name === "delete-confirm") {
    const target = screen.target;
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      <h1>Delete ${target}?</h1>
      <p>This erases ${target}'s progress on this device. Back it up first if you might want it back.</p>
      <div class="hold-bar"><div class="hold-fill" style="width:0%"></div></div>
      <div class="actions">
        <button class="hold-btn" data-hold="1">Hold to delete</button>
        <button class="secondary" data-cancel="1">Cancel</button>
      </div>
    </div>`;
    const fill = app.querySelector<HTMLElement>(".hold-fill")!;
    const stop = () => {
      if (deleteHoldTimer !== null) window.clearInterval(deleteHoldTimer);
      deleteHoldTimer = null;
      fill.style.width = "0%";
    };
    const hold = app.querySelector<HTMLButtonElement>("[data-hold]")!;
    hold.onpointerdown = (e) => {
      e.preventDefault();
      stop();
      const started = performance.now();
      deleteHoldTimer = window.setInterval(() => {
        const held = performance.now() - started;
        fill.style.width = `${Math.min(100, (held / HOLD_MS) * 100)}%`;
        if (held >= HOLD_MS) {
          stop();
          deletePlayer(target);
          setScreen({ name: "who" });
        }
      }, 40);
    };
    hold.onpointerup = stop;
    hold.onpointerleave = stop;
    hold.onpointercancel = stop;
    app.querySelector<HTMLButtonElement>("[data-cancel]")!.onclick = () => {
      stop();
      setScreen({ name: "who" });
    };
    return;
  }

  if (screen.name === "name-entry") {
    const { slots, cursor } = screen;
    app.innerHTML = `${narrow()}<div class="screen desktop-only">
      <h1>Enter your name</h1>
      <p class="hint">3 to 6 characters. Leave the last slots blank for a shorter name. You can type on the keyboard, or use the arrows.</p>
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
        <button class="secondary" data-back="1">Back</button>
        <span class="name-gap" aria-hidden="true"></span>
        <button class="name-enter" data-ok="1">Enter</button>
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
      void enterProfile(name);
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
      ${(() => {
        refreshBadges();
        const approved = episodes.filter((e) => e.review.status === "approved");
        return showcaseHtml(
          showcaseRows({
            episodes: approved,
            waves: WAVES,
            badges: loadBadges(),
            collection: loadCollection(),
            foundEndings: Object.fromEntries(approved.map((e) => [e.id, foundEndingIdsOf(loadBest(e.id))])),
          }),
        );
      })()}
      ${filterBar()}
      ${(() => {
        const progress: PickerProgress = {
          lastPlayedId: loadLastPlayed(),
          inProgress: episodes.filter((e) => {
            const s = loadSave(e.id);
            return Boolean(s && !s.over);
          }).map((e) => e.id),
          started: episodes.filter((e) => loadBest(e.id) || loadSave(e.id)).map((e) => e.id),
        };
        const { playNext, rest } = layoutPicker(episodes, progress);
        const tile = (ep: Episode, pinnedRow = false) => {
          const best = loadBest(ep.id);
          const saved = loadSave(ep.id);
          const badge = best?.beatHistory ? " · Beat history" : "";
          const foundN = foundEndingIdsOf(best).length;
          const endingsNote = foundN ? ` · Endings ${foundN} of ${countedEndings(ep.endings).length}` : "";
          const score = inferredStars(best)
            ? `Best ${best!.bestScore}`
            : best
              ? "Still finding a way through"
              : "Not played";
          const cont = saved?.over
            ? `<div class="continue">Finished · see your ending</div>`
            : saved
              ? `<div class="continue">${continueTurnLabel(saved, ep.turns)}</div>`
              : "";
          const win = winEndingId(ep);
          const bg = win ? endingUrl(artOf(ep), win) : null;
          const style = bg
            ? ` style="background-image:linear-gradient(rgba(11,16,34,.45),rgba(11,16,34,.88)),url(${bg})"`
            : "";
          const isNext = playNext?.id === ep.id;
          const tut = ep.tutorial
            ? `<span class="tut-badge">Tutorial${isNext && !best && !saved ? " · start here" : ""}</span>`
            : "";
          const nextBadge = isNext && !ep.tutorial ? `<span class="next-badge">Play next</span>` : isNext && ep.tutorial && (best || saved) ? `<span class="next-badge">Play next</span>` : "";
          // "Explain rules" lives next to the pinned episode, not inside a grid cell.
          const rules = pinnedRow ? `<button class="secondary rules-btn" data-rules="1">Explain rules</button>` : "";
          return `<div class="ep-row${ep.tutorial ? " tutorial" : ""}${isNext ? " play-next" : ""}"><button class="tile ep-tile" data-ep="${ep.id}"${style}>${nextBadge}${tut}<strong>${ep.title}</strong><div class="tagline">${tagline(ep)}</div><div class="ep-meta">${score}${badge}${endingsNote}</div>${cont}</button>${rules}</div>`;
        };
        // Pinned (full row, outside the grid): what to play next, else the last played, else the tutorial, else the first.
        const pinned =
          playNext ?? rest.find((e) => e.id === progress.lastPlayedId) ?? rest.find((e) => e.tutorial) ?? rest[0] ?? null;
        const built = rest.filter((ep) => ep !== pinned && matches(facets, ep.id, pickerFilter)).map((ep) => tile(ep));
        const soon = shownSoon()
          .slice(0, Math.max(0, EPISODE_SLOTS - rest.length))
          .map(
            (u) =>
              `<div class="tile ep-tile soon" aria-disabled="true"><span class="soon-badge">Coming soon</span><strong>${u.title}</strong><div class="tagline">${u.tagline}</div>${facetTags(u.id)}</div>`,
          );
        const cells = [...built, ...soon];
        return `${pinned ? `<div class="ep-pinned">${tile(pinned, true)}</div>` : ""}
      <h2 class="soon-h">${pinned ? "More episodes" : "Episodes"} (${built.length})</h2>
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
      ${settingsBar({ lockEasy: Boolean(ep.tutorial) })}
      <div class="actions">
        ${
          saved?.over
            ? `<button data-resume="1">See your ending</button>`
            : saved
              ? `<button data-resume="1">${continueTurnLabel(saved, ep.turns)}</button>`
              : ""
        }
        <button data-begin="1">${saved?.over ? "Play again" : saved ? "Begin new" : "Begin"}</button>
        <button class="secondary" data-back="1">Back</button>
      </div>
    </div>`;
    bindSettings(app);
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
          newBadgeIds = [];
          runHintLevel = currentHintLevel(ep.id);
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
      ${settingsBar({ lockEasy: Boolean(ep.tutorial) })}
      <div class="actions">
        <button data-begin="1">Begin</button>
        <button class="secondary" data-back="1">Back</button>
      </div>
    </div>`;
    bindSettings(app);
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
    const after =
      lastOutcome && lastOutcome.episodeId === ep.id && lastOutcome.turn === state.turn
        ? lastOutcome.html
        : state.lastAfter
          ? `<div class="after-line">${state.lastAfter}</div>`
          : "";
    app.innerHTML = `${narrow()}<div class="screen desktop-only play-screen">
      ${switchPlayerBar()}
      <canvas id="play-title" height="24"></canvas>
      <div class="play-top">
        <p class="turn-meta">${playTurnLabel(state, ep.turns)}${
          ep.tutorial || state.difficulty === "easy"
            ? ` <span class="diff-badge">Easy</span>`
            : ""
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
          ${playStatusHtml(ep, state)}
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
            ${choiceOrder(state.seed, card.id, card.choices.length)
              .map((i, pos) => {
                const ch = card.choices[i]!;
                const level = currentHintLevel(ep.id);
                const why =
                  ch.why && (ep.tutorial || level === "full")
                    ? `<div class="why">${ch.why}</div>`
                    : "";
                const mark =
                  ch.obvious && (ep.tutorial || level === "full")
                    ? `<span class="obvious">obvious</span> `
                    : "";
                return `<button data-choice="${i}">${mark}${choiceLabel(ch, pos, ep, level, state.difficulty)}${why}</button>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    </div>`;

    const playTitle = app.querySelector<HTMLCanvasElement>("#play-title");
    if (playTitle) drawPixelText(playTitle, ep.title, "#e8e3c8", 2);
    const denBg = app.querySelector<HTMLCanvasElement>("#den-bg");
    const dUrl = playSceneUrl(artOf(ep), card.speaker);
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
    animateMeters(ep, state);

    const choicesRenderedAt = performance.now();
    app.querySelectorAll<HTMLButtonElement>("[data-choice]").forEach((btn) => {
      btn.onclick = () => {
        if (!isChoiceArmed(performance.now(), choicesRenderedAt)) return;
        pickChoice(ep, state, Number(btn.dataset.choice));
      };
    });
    app.querySelector<HTMLButtonElement>("[data-explain]")!.onclick = () =>
      showModal("Explain", explainCard(ep, card, ep.tutorial === true ? "full" : currentHintLevel(ep.id), choiceOrder(state.seed, card.id, card.choices.length)));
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
        ${v.tier === "lose" || (v.tier === "win" && v.headline !== "Congratulations, you've made it!") ? "" : `<div class="confetti" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`}
      </div>
      <p class="verdict-why">${v.why}</p>
      ${newBadgesHtml(WAVES, newBadgeIds)}
      ${(() => {
        // An ending without its own picture borrows one from a sibling of the same kind (e.g. another leader-falls ending).
        const u = resolveEndingUrl(artOf(ep), r.ending, ep.endings);
        return u ? `<img class="ending-art" src="${u}" alt="">` : "";
      })()}
      <h2 class="ending-name">${r.ending.title}</h2>
      <p class="vscope">${r.ending.text}</p>
      ${(() => {
        const toll = companionToll(ep, state);
        return toll ? `<p class="ending-toll">${toll}</p>` : "";
      })()}
      <div class="score-card">
        ${bar("Your score", v.score, v.tier)}
        ${v.tier === "lose" || ep.tutorial ? "" : bar("History", history, "history")}
      </div>
      ${renderFates(ep, state, Boolean(r.ending.leaderFalls), { collapsed: Boolean(r.ending.collapseMeter || r.ending.collapse) })}
      ${
        r.ending.collapseMeter
          ? collapseReviewHtml(ep, state, r.ending.collapseMeter, { hintsWereOn: runHintLevel !== "off" })
          : r.ending.collapse
            ? collapseReviewHtml(
                ep,
                state,
                (["food", "unity", "strength", "honor"] as const).find((k) => state.meters[k] <= 0) ?? "food",
                { hintsWereOn: runHintLevel !== "off" },
              )
            : ""
      }
      <div class="actions">
        ${(() => {
          const collapsed = Boolean(r.ending.collapse || r.ending.collapseMeter);
          const lost = Boolean(collapsed || r.ending.leaderFalls || v.tier === "lose");
          const meter =
            r.ending.collapseMeter ??
            (["food", "unity", "strength", "honor"] as const).find((k) => state.meters[k] <= 0);
          const rec = collapsed && meter ? suggestRecovery(ep, state, meter) : null;
          return endingRecoveryHtml({
            difficulty: state.difficulty,
            collapsed,
            lost,
            dropTurn: rec?.turn,
            lastTurn: state.rewindSnapshot?.turn,
          });
        })()}
        <button data-reveal="1">${ep.tutorial ? "What was going on" : "See what really happened"}</button>
        <button class="secondary" data-story="1">The story so far</button>
        <button class="secondary" data-all-endings="1">All endings</button>
        <button class="secondary" data-again="1">Play again</button>
        <button class="secondary" data-picker="1">Episode list</button>
      </div>
    </div>`;
    paintPortraits(ep);
    const goToTurn = (turn: number, viaSnapshot: boolean) => {
      endingRecorded = false;
      newBadgeIds = [];
      const prev = viaSnapshot ? rewind(ep, state) : replayToTurn(ep, state, turn);
      if (!prev.over) {
        writeSave(ep.id, prev);
        setScreen({ name: "play", episode: ep, state: prev });
      }
    };
    const retryTurn = app.querySelector<HTMLButtonElement>("[data-retry-turn]");
    if (retryTurn) {
      retryTurn.onclick = () => goToTurn(state.rewindSnapshot?.turn ?? state.turn, true);
    }
    const retryDrop = app.querySelector<HTMLButtonElement>("[data-retry-drop]");
    if (retryDrop) {
      retryDrop.onclick = () => goToTurn(Number(retryDrop.dataset.retryDrop), false);
    }
    const retryHints = app.querySelector<HTMLButtonElement>("[data-retry-hints]");
    if (retryHints) {
      retryHints.onclick = () => {
        setForceHints(ep.id);
        beginEpisode(ep);
      };
    }
    const tryEasy = app.querySelector<HTMLButtonElement>("[data-try-easy]");
    if (tryEasy) {
      tryEasy.onclick = () => {
        savePrefs({ ...loadPrefs(), difficulty: "easy" });
        beginEpisode(ep);
      };
    }
    app.querySelector<HTMLButtonElement>("[data-story]")!.onclick = () =>
      showModal("The story so far", storySoFar(ep, state));
    // Open for every outcome, happy or not: lost runs count as found endings too.
    app.querySelector<HTMLButtonElement>("[data-all-endings]")!.onclick = () =>
      showModal(`Endings: ${ep.title}`, albumHtmlFor([ep], true), false);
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
    const quiz = buildQuiz(ep, state.seed);
    app.innerHTML = `${narrow()}<div class="screen desktop-only reveal">
      ${switchPlayerBar()}
      <h1>${story ? "What was going on" : "Reveal"}</h1>
      <p>You ended at turn ${state.turn}.</p>
      ${
        story
          ? ""
          : `<p>Your score ${r.score} vs history ${ep.computed?.historyScore?.toFixed(0) ?? "?"}</p>`
      }
      ${revealHistoryHtml(ep)}
      ${quiz ? quizHtml(quiz) : ""}
      <div class="reveal-maps"${quiz ? " hidden" : ""}>
      <h3>${story ? "Who was who" : "Faction map"}</h3>
      <ul class="reveal-map">${Object.entries(rev.factionMap)
        .map(([k, v]) => `<li>${factionName(ep, k)} → ${v}</li>`)
        .join("")}</ul>
      ${
        rev.companionMap
          ? `<ul class="reveal-map">${Object.entries(rev.companionMap)
              .map(([k, v]) => `<li>${companionName(ep, k)} → ${v}</li>`)
              .join("")}</ul>`
          : ""
      }
      </div>
      ${
        story
          ? ""
          : `<h3>Sources</h3><ul>${rev.sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a></li>`).join("")}</ul>`
      }
      ${revealCollectionHtml(ep)}
      <p class="reveal-wonder">${story ? "If you were in this story, what would you have done?" : "If you had been there, what would you have done?"} Talk it over, then play again if you like.</p>
      <div class="actions">
        <button data-ending="1">Back to the ending</button>
        <button class="secondary" data-picker="1">Back to episodes</button>
      </div>
    </div>`;
    if (quiz) bindQuiz(quiz);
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

  if (screen.name === "studio") {
    if (!getCurrentPlayer()) {
      setScreen({ name: "who" });
      return;
    }
    app.innerHTML = `${bgLayer()}${narrow()}<div id="studio-root"></div>`;
    mountStudio({
      root: app.querySelector<HTMLElement>("#studio-root")!,
      stories: studioStories(),
      load: loadArtStore,
      save: saveArtStore,
      loadImages: loadImageStore,
      saveImages: saveImageStore,
      builtins: studioBuiltins,
      changed: () => {
        artCache = null;
      },
      close: () => setScreen({ name: "picker" }),
      confirm: confirmModal,
    });
    return;
  }

  if (screen.name === "records") {
    bindRecordsScreen();
    return;
  }

  if (import.meta.env.DEV && (screen.name === "admin" || screen.name === "admin-episode")) {
    renderAdmin();
    return;
  }

  if (screen.name === "about") {
    app.innerHTML = `${narrow()}<div class="screen desktop-only about-screen">
      ${getCurrentPlayer() ? switchPlayerBar() : ""}
      ${aboutHtml()}
      <div class="actions">
        <button data-back="1">Back</button>
      </div>
    </div>`;
    app.querySelector<HTMLButtonElement>("[data-back]")!.onclick = () => {
      setScreen({ name: getCurrentPlayer() ? "picker" : "who" });
    };
    const sw = app.querySelector<HTMLButtonElement>("[data-switch]");
    if (sw) {
      sw.onclick = () => {
        setCurrentPlayer(null);
        setScreen({ name: "who" });
      };
    }
    return;
  }
}



window.addEventListener("keydown", (e) => {
  if (screen.name === "name-entry") {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      screen = { ...screen, cursor: Math.max(0, screen.cursor - 1) };
      render();
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      screen = { ...screen, cursor: Math.min(5, screen.cursor + 1) };
      render();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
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
      if (name) void enterProfile(name);
      return;
    }
    if (/^[a-zA-Z0-9]$/.test(e.key)) {
      e.preventDefault();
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
    if (e.key === "Backspace") {
      e.preventDefault();
      const slotsNext = [...screen.slots];
      if (slotsNext[screen.cursor] !== " ") {
        slotsNext[screen.cursor] = " ";
        screen = { ...screen, slots: slotsNext };
      } else if (screen.cursor > 0) {
        const i = screen.cursor - 1;
        slotsNext[i] = " ";
        screen = { ...screen, slots: slotsNext, cursor: i };
      }
      render();
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      const slotsNext = [...screen.slots];
      slotsNext[screen.cursor] = " ";
      screen = { ...screen, slots: slotsNext, cursor: Math.min(5, screen.cursor + 1) };
      render();
      return;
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
    const shown = currentCard(screen.episode, screen.state);
    const order = shown ? choiceOrder(screen.state.seed, shown.id, shown.choices.length) : [];
    pickChoice(screen.episode, screen.state, order[action.index] ?? action.index);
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
  // Any screen that shows an episode can underline words (start splash, briefing, play, leave, fall, ending, reveal), so each must resolve them.
  if (!("episode" in screen)) return null;
  const ep = screen.episode;
  const state = "state" in screen ? screen.state : newGame(ep, 1);
  const profile = key.startsWith("history:")
    ? historyNameProfile(ep, key)
    : /^(term|clan):/.test(key)
      ? vocabProfile(ep, state, key, worldVocab)
      : buildProfile(ep, state, key);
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

function openEndingFromTile(el: Element): boolean {
  const tile = el.closest<HTMLElement>("[data-ending-open]");
  if (!tile) return false;
  const [epId, endingId] = tile.dataset.endingOpen!.split("|");
  const ep = episodes.find((x) => x.id === epId);
  if (!ep || !endingId) return false;
  const ending = ep.endings.find((x) => x.id === endingId);
  showModal(ending?.title ?? "Ending", endingDetailHtml(ep, endingId), false);
  return true;
}
// Document-level so tiles inside a modal (the per-episode "All endings" list) work too.
document.addEventListener("click", (e) => {
  if (e.target instanceof Element && e.target.closest("[data-studio]")) {
    e.preventDefault();
    setScreen({ name: "studio" });
    return;
  }
  if (e.target instanceof Element && e.target.closest("[data-pin]")) {
    e.preventDefault();
    void managePin();
    return;
  }
  if (e.target instanceof Element && openEndingFromTile(e.target)) {
    e.preventDefault();
    return;
  }
  // Document-level so history cards inside a modal (the per-story endings list) open too.
  const hc = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-history-card]") : null;
  if (hc) {
    const card = cardById(episodes, hc.dataset.historyCard ?? "");
    if (card) showModal(card.title, historyCardBodyHtml(card), false);
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target instanceof Element && e.target.matches("[data-ending-open]")) {
    e.preventDefault();
    openEndingFromTile(e.target);
  }
});

document.getElementById("app")!.addEventListener("click", (e) => {
  const el = e.target;
  if (!(el instanceof Element)) return;
  if (el.closest("[data-home]")) {
    e.preventDefault();
    setScreen(getCurrentPlayer() ? { name: "picker" } : { name: "who" });
    return;
  }
  if (el.closest("[data-about]")) {
    e.preventDefault();
    setScreen({ name: "about" });
    return;
  }
  if (el.closest("[data-records]")) {
    e.preventDefault();
    if (!getCurrentPlayer()) {
      setScreen({ name: "who" });
      return;
    }
    // A Home card opens Records at its own section (endings and history cards live on each episode's row).
    const anchor = el.closest<HTMLElement>("[data-records]")?.dataset.records ?? "";
    recordsAnchor = anchor.startsWith("records-") ? anchor : null;
    setScreen({ name: "records" });
  }
});

function bootMigrateThenRender(): void {
  const params = new URLSearchParams(location.search);
  if (params.has("new") && isCanonicalHost(location.hostname)) {
    markImportHandled(localStorage, "skipped");
    history.replaceState(null, "", stripMigrateParams(location.href));
  }

  const redirect = bridgeRedirectUrl({
    hostname: location.hostname,
    search: location.search,
    playerCount: listPlayers().length,
    importDone: importAlreadyHandled(localStorage),
    returnOrigin: location.origin,
  });
  if (redirect) {
    location.replace(redirect);
    return;
  }

  const run = async () => {
    // Always accept bridge payloads: mergeBackup only adds/improves, never lowers progress.
    if (isFromBridge(location.search)) {
      const imported = await receiveBridgeImport();
      history.replaceState(null, "", stripMigrateParams(location.href));
      if (imported && imported.players.length) {
        markImportHandled(localStorage, "imported");
        migrateNotice =
          imported.players.length === 1
            ? `Brought over ${imported.players[0]} (merged safely).`
            : `Brought over ${imported.players.join(", ")} (merged safely).`;
        screen = initialScreen();
      } else if (imported && imported.players.length === 0) {
        markImportHandled(localStorage, "imported");
        migrateNotice = "No clans came across. You can start a new player here.";
      } else {
        migrateNotice =
          "Could not bring progress automatically. Use “Restore a profile from a backup file” below, or try “Don't see your clan here?” again.";
      }
    }
    render();
  };

  void run();
  void Promise.all(episodes.map(async (e) => arts.set(e.id, await loadArt(e.id)))).then(() => {
    if (screen.name !== "name-entry" && screen.name !== "delete-confirm" && screen.name !== "fall") render();
  });
}

/** Receive Backup[] from the github.io bridge opener; register via importPlayerBackup. */
function receiveBridgeImport(): Promise<MigrateImportResult | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: MigrateImportResult | null) => {
      if (done) return;
      done = true;
      window.removeEventListener("message", onMsg);
      resolve(value);
    };
    const onMsg = (ev: MessageEvent) => {
      if (!bridgeOriginAllowed(ev.origin)) return;
      const backups = parseMigratePayload(ev.data);
      if (!backups) return;
      const players: string[] = [];
      const reports: MigrateImportResult["reports"] = {};
      for (const b of backups) {
        const name = normalizePlayerName(b.player);
        if (!name) continue;
        const report = importPlayerBackup(b, name);
        if (report) {
          players.push(name);
          reports[name] = report;
        }
      }
      finish({ players, reports });
    };
    window.addEventListener("message", onMsg);
    try {
      if (!window.opener) {
        finish(null);
        return;
      }
      window.opener.postMessage({ type: MSG_READY }, "https://blazzer.github.io");
    } catch {
      finish(null);
      return;
    }
    window.setTimeout(() => finish(null), 12_000);
  });
}

if (import.meta.env.DEV) installAdminToggle();
installMusicToggle();
bootMigrateThenRender();
