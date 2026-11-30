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

export function recordsCompareHtml(
  currentPlayer: string,
  players: string[],
  episodes: EpisodeSummary[],
  load: (player: string, episodeId: string) => EpisodeRecord | null,
): string {
  const names = players.length ? players : [currentPlayer];
  const note =
    names.length < 2
      ? `<p class="records-note">When a sibling or friend plays on this device too, their best runs will show here side by side.</p>`
      : `<p class="records-note">There is no winner here — just each player's best run, side by side.</p>`;
  const head = `<tr><th scope="col">Episode</th>${names
    .map((n) => `<th scope="col" class="player-col${n === currentPlayer ? " is-you" : ""}">${esc(n)}${n === currentPlayer ? ` <span class="you-mark">you</span>` : ""}</th>`)
    .join("")}</tr>`;
  const body = episodes
    .map((ep) => {
      const cells = names
        .map((n) => {
          const cell = compareCell(load(n, ep.id), ep.endingCount);
          const score =
            cell.finished && cell.bestScore !== null
              ? `<div class="records-score">${cell.bestScore}</div>`
              : cell.played
                ? ""
                : "";
          const endings =
            cell.foundEndings > 0
              ? `<div class="records-endings">Endings ${cell.foundEndings} of ${cell.endingCount}</div>`
              : "";
          return `<td class="${n === currentPlayer ? "is-you" : ""}"><div class="records-stars" aria-label="${cell.stars ? `${cell.stars} stars` : "No finish yet"}">${starText(cell.stars)}</div>${score}<div class="records-status">${esc(cell.status)}</div>${endings}</td>`;
        })
        .join("");
      return `<tr><th scope="row">${esc(ep.title)}${ep.tutorial ? ` <span class="tut-badge">Tutorial</span>` : ""}</th>${cells}</tr>`;
    })
    .join("");
  return `<section class="records-section" id="records-compare">
    <h2>Best runs</h2>
    ${note}
    <div class="records-wrap">
      <table class="records-table">
        <thead>${head}</thead>
        <tbody>${body}</tbody>
      </table>
    </div>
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

export function recordsShell(currentPlayer: string, compare: string, album: string, gallery: string): string {
  return `<h1>Records</h1>
    <p class="records-lead">Playing as <strong>${esc(currentPlayer)}</strong>. Compare best runs, see endings you have found, and look through your history cards.</p>
    ${compare}
    ${album}
    ${gallery}`;
}
