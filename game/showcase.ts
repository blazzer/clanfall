import { allBadges, type BadgeState, type Wave } from "./achievements";
import { allHistoryCards, type RevealSource } from "./history-cards";
import { countedEndings } from "./endings-album";
import type { Episode } from "../schema/episode";
import type { PlayerCollection } from "./storage";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type ShowcaseRow = { label: string; have: number; total: number; recent: { icon: string; text: string; sub?: string }[] };

const LATEST = 4;

/** Newest first. Uses the stored collecting order, falling back to the tail of the saved list for older profiles. */
function newest(ordered: string[] | undefined, all: string[]): string[] {
  const o = (ordered ?? []).filter((x) => all.includes(x));
  const rest = all.filter((x) => !o.includes(x));
  return [...rest, ...o].slice(-LATEST).reverse();
}

export type ShowcaseInput = {
  episodes: Episode[];
  waves: Wave[];
  badges: BadgeState;
  collection: PlayerCollection;
  /** Counted ending ids reached, per episode id. */
  foundEndings: Record<string, string[]>;
};

export function showcaseRows(i: ShowcaseInput): ShowcaseRow[] {
  // Badges: by date earned.
  const defs = allBadges(i.waves);
  const earned = defs
    .filter((d) => i.badges.earned[d.id])
    .sort((a, b) => (i.badges.earned[a.id]! < i.badges.earned[b.id]! ? 1 : -1))
    .slice(0, LATEST);
  const badges: ShowcaseRow = {
    label: "Badges",
    have: Object.keys(i.badges.earned).filter((id) => defs.some((d) => d.id === id)).length,
    total: defs.length,
    recent: earned.map((d) => ({ icon: d.icon, text: d.name })),
  };

  // History cards.
  const cards = allHistoryCards(i.episodes as RevealSource[]);
  const have = new Set(i.collection.historyCardIds);
  const ids = cards.filter((c) => have.has(c.id)).map((c) => c.id);
  const history: ShowcaseRow = {
    label: "History cards",
    have: ids.length,
    total: cards.length,
    recent: newest(i.collection.recent, ids).map((id) => {
      const c = cards.find((x) => x.id === id)!;
      return { icon: "❖", text: c.title, sub: c.kicker };
    }),
  };

  // Endings.
  const tag = (epId: string, endId: string) => `${epId}|${endId}`;
  const all: string[] = [];
  const reached: string[] = [];
  for (const ep of i.episodes) {
    const found = new Set(i.foundEndings[ep.id] ?? []);
    for (const e of countedEndings(ep.endings)) {
      all.push(tag(ep.id, e.id));
      if (found.has(e.id)) reached.push(tag(ep.id, e.id));
    }
  }
  const endings: ShowcaseRow = {
    label: "Endings",
    have: reached.length,
    total: all.length,
    recent: newest(i.collection.recentEndings, reached).map((t) => {
      const [epId, endId] = t.split("|");
      const ep = i.episodes.find((e) => e.id === epId)!;
      return { icon: "⚑", text: ep.endings.find((e) => e.id === endId)!.title, sub: ep.title };
    }),
  };
  return [badges, history, endings];
}

/** A Steam-style showcase at the top of the home screen: count, progress bar and the latest few of each. */
const ANCHOR: Record<string, string> = { Badges: "records-badges", "History cards": "records-compare", Endings: "records-compare" };

export function showcaseHtml(rows: ShowcaseRow[]): string {
  return `<div class="showcase">${rows
    .map((r) => {
      const pct = r.total ? Math.round((r.have / r.total) * 100) : 0;
      return `<button type="button" class="showcase-card" data-records="${ANCHOR[r.label] ?? "1"}" title="Open Records">
        <div class="showcase-head"><strong>${esc(r.label)}</strong><span>${r.have} of ${r.total}</span></div>
        <div class="showcase-bar" aria-hidden="true"><div style="width:${pct}%"></div></div>
        <ul class="showcase-recent">${
          r.recent.length
            ? r.recent.map((x) => `<li><span class="badge-icon" aria-hidden="true">${x.icon}</span><span>${esc(x.text)}${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span></li>`).join("")
            : `<li class="none">Nothing yet</li>`
        }</ul>
      </button>`;
    })
    .join("")}</div>`;
}
