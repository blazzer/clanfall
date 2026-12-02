import type { Episode } from "../schema/episode";
import type { GameState } from "../engine";
import { result } from "../engine";
import type { EpisodeRecord } from "./storage";
import { foundEndingIdsOf, inferredStars } from "./storage";
import { verdictFor } from "./verdict";

export type EpisodeSummary = {
  id: string;
  title: string;
  tutorial?: boolean;
  endingCount: number;
};

export type CompareCell = {
  played: boolean;
  finished: boolean;
  bestScore: number | null;
  stars: 2 | 3 | null;
  beatHistory: boolean;
  foundEndings: number;
  endingCount: number;
  status: string;
};

/** Gentle status for a player's record. Never shames a lower score or a collapse. */
export function recordStatus(rec: EpisodeRecord | null): string {
  if (!rec) return "Not played yet";
  const stars = inferredStars(rec);
  if (stars === 3) return "Beat history!";
  if (stars === 2) return "Made it through";
  return "Still finding a way through";
}

export function compareCell(rec: EpisodeRecord | null, endingCount: number): CompareCell {
  const stars = inferredStars(rec);
  return {
    played: Boolean(rec),
    finished: stars !== null,
    bestScore: rec && stars !== null ? rec.bestScore : null,
    stars,
    beatHistory: stars === 3,
    foundEndings: foundEndingIdsOf(rec).length,
    endingCount,
    status: recordStatus(rec),
  };
}

/** Stars, best score, and beat-history flags come only from a finished non-loss run. */
export function recordFromRun(ep: Episode, state: GameState): EpisodeRecord {
  const r = result(ep, state);
  const v = verdictFor(ep, state);
  const lost = v.tier === "lose" || v.stars === 0;
  return {
    bestScore: r.score,
    beatHistory: v.beatHistory === true,
    lastEndingId: r.ending.id,
    collapsed: lost,
    bestStars: v.stars,
    foundEndingIds: [r.ending.id],
  };
}

export function starText(stars: 2 | 3 | null): string {
  if (stars === 3) return "★★★";
  if (stars === 2) return "★★";
  return "—";
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type RecordsSort = "episode" | "score-desc" | "score-asc" | "recent";
export type RecordsView = { playedOnly: boolean; sort: RecordsSort };
export const DEFAULT_RECORDS_VIEW: RecordsView = { playedOnly: true, sort: "episode" };
export const SORT_LABELS: Record<RecordsSort, string> = {
  episode: "Episode number",
  "score-desc": "Best score, highest first",
  "score-asc": "Best score, lowest first",
  recent: "Last played",
};

/** A small pixel book with a star: the button that opens a story's endings and history cards. */
export const BOOK_ART = `<svg viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true">
  <rect x="1" y="3" width="14" height="11" fill="#6b3f2a"/><rect x="2" y="4" width="6" height="9" fill="#f3e3c3"/><rect x="8" y="4" width="6" height="9" fill="#e8d3a8"/>
  <rect x="7" y="3" width="2" height="11" fill="#4a2a1a"/><rect x="3" y="6" width="4" height="1" fill="#b9a37a"/><rect x="3" y="8" width="4" height="1" fill="#b9a37a"/><rect x="3" y="10" width="3" height="1" fill="#b9a37a"/>
  <rect x="11" y="6" width="1" height="1" fill="#f4d03f"/><rect x="10" y="7" width="3" height="1" fill="#f4d03f"/><rect x="11" y="8" width="1" height="1" fill="#f4d03f"/>
  <rect x="13" y="1" width="1" height="1" fill="#f4d03f"/><rect x="2" y="1" width="1" height="1" fill="#f4d03f"/><rect x="14" y="2" width="1" height="1" fill="#fff"/>
</svg>`;

/** Rows to show, in order. "Played" means any shown player has a record for the episode. Pure. */
export function visibleEpisodes(
  episodes: EpisodeSummary[],
  players: string[],
  currentPlayer: string,
  load: (player: string, episodeId: string) => EpisodeRecord | null,
  view: RecordsView,
): EpisodeSummary[] {
  const names = players.length ? players : [currentPlayer];
  const rows = episodes.map((ep, i) => {
    const mine = load(currentPlayer, ep.id);
    const cell = compareCell(mine, ep.endingCount);
    return { ep, i, played: names.some((n) => load(n, ep.id)), score: cell.bestScore, when: mine?.lastPlayed ?? "" };
  });
  const shown = rows.filter((r) => !view.playedOnly || r.played);
  const byNumber = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.i - b.i;
  // Episodes without a score (or a date) always go last, in episode order.
  const ranked = (key: (r: (typeof rows)[number]) => number | string | null, dir: 1 | -1) => (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    const x = key(a);
    const y = key(b);
    if (x === null && y === null) return byNumber(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    return x === y ? byNumber(a, b) : (x < y ? -1 : 1) * dir;
  };
  if (view.sort === "score-desc") shown.sort(ranked((r) => r.score, -1));
  else if (view.sort === "score-asc") shown.sort(ranked((r) => r.score, 1));
  else if (view.sort === "recent") shown.sort(ranked((r) => r.when || null, -1));
  else shown.sort(byNumber);
  return shown.map((r) => r.ep);
}

export function recordsCompareHtml(
  currentPlayer: string,
  players: string[],
  episodes: EpisodeSummary[],
  load: (player: string, episodeId: string) => EpisodeRecord | null,
  opts: { view?: RecordsView; coverFor?: (episodeId: string) => string | null; /** The tutorial, offered when nothing has been played yet. */ tutorialId?: string } = {},
): string {
  const view = opts.view ?? DEFAULT_RECORDS_VIEW;
  const names = players.length ? players : [currentPlayer];
  const note =
    names.length < 2
      ? `<p class="records-note">When a sibling or friend plays on this device too, their best runs will show here side by side.</p>`
      : `<p class="records-note">There is no winner here — just each player's best run, side by side.</p>`;
  const controls = `<div class="records-controls">
      <label class="check"><input type="checkbox" id="rec-played" ${view.playedOnly ? "checked" : ""}> Played only</label>
      <label>Sort <select id="rec-sort">${(Object.keys(SORT_LABELS) as RecordsSort[])
        .map((k) => `<option value="${k}" ${view.sort === k ? "selected" : ""}>${esc(SORT_LABELS[k])}</option>`)
        .join("")}</select></label>
    </div>`;
  const head = `<tr><th scope="col">Episode</th>${names
    .map((n) => `<th scope="col" class="player-col${n === currentPlayer ? " is-you" : " is-other"}">${esc(n)}${n === currentPlayer ? ` <span class="you-mark">you</span>` : ""}</th>`)
    .join("")}</tr>`;
  const shown = visibleEpisodes(episodes, names, currentPlayer, load, view);
  const body = shown
    .map((ep) => {
      const cells = names
        .map((n) => {
          const cell = compareCell(load(n, ep.id), ep.endingCount);
          const score = cell.finished && cell.bestScore !== null ? `<div class="records-score">${cell.bestScore}</div>` : "";
          const endings = cell.foundEndings > 0 ? `<div class="records-endings">Endings ${cell.foundEndings} of ${cell.endingCount}</div>` : "";
          return `<td class="${n === currentPlayer ? "is-you" : "is-other"}" data-story-open="${esc(ep.id)}" data-story-player="${esc(n)}" title="${n === currentPlayer ? "Your" : esc(n) + "'s"} endings and history cards"><div class="records-stars" aria-label="${cell.stars ? `${cell.stars} stars` : "No finish yet"}">${starText(cell.stars)}</div>${score}<div class="records-status">${esc(cell.status)}</div>${endings}</td>`;
        })
        .join("");
      const cover = opts.coverFor?.(ep.id);
      // The episode's art sits behind the whole row, dimmed (same look as its tile on the home screen).
      const bg = cover ? ` style="background-image:linear-gradient(90deg,rgba(11,16,34,.9),rgba(11,16,34,.62) 40%,rgba(11,16,34,.86)),url(${esc(cover)})"` : "";
      return `<tr class="rec-row${cover ? " has-cover" : ""}"${bg} data-story-open="${esc(ep.id)}" tabindex="0" title="Open ${esc(ep.title)}: endings and history cards"><th scope="row"><div class="rec-ep"><span class="rec-title">${esc(ep.title)}${ep.tutorial ? ` <span class="tut-badge">Tutorial</span>` : ""}</span><button type="button" class="endings-art" data-story-open="${esc(ep.id)}" aria-label="Endings and history cards for ${esc(ep.title)}">${BOOK_ART}</button></div></th>${cells}</tr>`;
    })
    .join("");
  const empty = shown.length
    ? ""
    : opts.tutorialId
      ? `<p class="records-empty"><strong>Nothing yet - start playing!</strong> <button type="button" class="link-btn" data-play-tutorial="${esc(opts.tutorialId)}">Start the tutorial</button></p>`
      : `<p class="records-note">Nothing yet. Untick "Played only" to see every episode.</p>`;
  return `<section class="records-section" id="records-compare">
    <h2>Best runs</h2>
    ${note}
    ${controls}
    <div class="records-wrap">
      <table class="records-table">
        <thead>${head}</thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    ${empty}
    <button class="secondary small" data-export-records="1">Save a copy of these records</button>
    <p class="records-note">The copy stays as a file on this device. Clanfall does not send it anywhere.</p>
  </section>`;
}

export type RecordsExport = {
  note: string;
  exportedAt: string;
  players: {
    name: string;
    episodes: Record<
      string,
      {
        bestScore: number;
        bestStars: 2 | 3 | null;
        beatHistory: boolean;
        foundEndingIds: string[];
        status: string;
      }
    >;
    historyCardIds: string[];
  }[];
};

export function recordsExportPayload(
  players: string[],
  episodes: EpisodeSummary[],
  load: (player: string, episodeId: string) => EpisodeRecord | null,
  collectionFor: (player: string) => string[],
  exportedAt: string,
): RecordsExport {
  return {
    note: "This file stays on your device. Clanfall does not send it anywhere. Episode ids are the game's internal names; some of them name the real historical events.",
    exportedAt,
    players: players.map((name) => ({
      name,
      episodes: Object.fromEntries(
        episodes.map((ep) => {
          const rec = load(name, ep.id);
          const cell = compareCell(rec, ep.endingCount);
          return [
            ep.id,
            {
              bestScore: cell.bestScore ?? 0,
              bestStars: cell.stars,
              beatHistory: cell.beatHistory,
              foundEndingIds: foundEndingIdsOf(rec),
              status: cell.status,
            },
          ];
        }),
      ),
      historyCardIds: collectionFor(name),
    })),
  };
}

export function recordsShell(currentPlayer: string, badges: string, compare: string): string {
  return `<h1>Records</h1>
    <p class="records-lead">Playing as <strong>${esc(currentPlayer)}</strong>. Your badges, then your best runs. Open an episode to see its endings and history cards.</p>
    ${badges}
    ${compare}`;
}
