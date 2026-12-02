import type { Ending } from "../schema/episode";

export type AlbumItem = {
  id: string;
  found: boolean;
  title: string | null;
  tease: string;
};

/**
 * Collapse endings (a meter ran out) are real endings but are not counted or collected: they don't add to
 * "Endings found x of y", the album, the picker count or the finale tally.
 */
export function isCollapseEnding(e: { id: string; collapse?: boolean; collapseMeter?: string }): boolean {
  return Boolean(e.collapse || e.collapseMeter || e.id.startsWith("collapse-"));
}

/** Endings that count toward the album and totals. */
export function countedEndings(endings: Ending[]): Ending[] {
  return endings.filter((e) => !isCollapseEnding(e));
}

/** One-line tease that does not name the ending, the meters, or what happens. */
export function endingTease(ending: Ending): string {
  if (ending.collapseMeter || ending.collapse) {
    return "A harder way the story can end, if something the clan needs runs out.";
  }
  if (ending.leaderFalls) return "A harder way the story can end, if things go very wrong.";
  if (ending.bonus >= 20) return "A hopeful way the story can close.";
  if (ending.bonus <= 0) return "A tougher way the story can close.";
  return "Another way the story can close.";
}

export function isReachableEnding(ending: Ending, reachCounts?: Record<string, number>): boolean {
  if (!reachCounts) return true;
  return (reachCounts[ending.id] ?? 0) > 0;
}

/** First unfound ending the simulator has actually reached. */
export function nextEndingToTry(
  endings: Ending[],
  foundIds: readonly string[],
  reachCounts?: Record<string, number>,
): Ending | null {
  const have = new Set(foundIds);
  return countedEndings(endings).find((ending) => !have.has(ending.id) && isReachableEnding(ending, reachCounts)) ?? null;
}

export function nextEndingHint(ending: Ending): string {
  const rest = endingTease(ending).replace(/^A /, "there is still a ");
  return `A gentle next try: ${rest} Play again when you like.`;
}

export function albumFor(
  endings: Ending[],
  foundIds: readonly string[],
): { found: number; total: number; items: AlbumItem[] } {
  const have = new Set(foundIds);
  const items = countedEndings(endings).map((ending) => {
    const found = have.has(ending.id);
    return {
      id: ending.id,
      found,
      title: found ? ending.title : null,
      tease: endingTease(ending),
    };
  });
  return { found: items.filter((i) => i.found).length, total: items.length, items };
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type AlbumEpisode = {
  id: string;
  title: string;
  endings: Ending[];
};

export type AlbumArtFn = (episodeId: string, endingId: string, collapseMeter?: string) => string | null;
export type AlbumReachFn = (episodeId: string) => Record<string, number> | undefined;
export type AlbumExtras = {
  /** Every ending id on record for the story, collapses included. */
  rawFoundFor?: (episodeId: string) => string[];
  /** History cards collected from the story. */
  cardsFor?: (episodeId: string) => { id: string; title: string; kicker: string }[];
  /** Per-story badges achieved in the story. */
  badgesFor?: (episodeId: string) => { icon: string; name: string }[];
};

export function endingsAlbumHtml(
  episodes: AlbumEpisode[],
  foundFor: (episodeId: string) => string[],
  opts?: { artFor?: AlbumArtFn; reachFor?: AlbumReachFn; /** One story in a popup that already has its title: no section heading. */ compact?: boolean } & AlbumExtras,
): string {
  const blocks = episodes
    .map((ep) => {
      const album = albumFor(ep.endings, foundFor(ep.id));
      const next = nextEndingToTry(ep.endings, foundFor(ep.id), opts?.reachFor?.(ep.id));
      const hint = next ? `<p class="records-note next-ending">${esc(nextEndingHint(next))}</p>` : "";
      const tiles = album.items
        .map((item) => {
          const ending = ep.endings.find((e) => e.id === item.id);
          if (item.found) {
            const art = ending ? opts?.artFor?.(ep.id, ending.id, ending.collapseMeter) : null;
            const mark = art
              ? `<img class="ending-thumb" src="${esc(art)}" alt="">`
              : `<div class="ending-mark" aria-hidden="true">◉</div>`;
            return `<li class="ending-tile found" data-ending-open="${esc(ep.id)}|${esc(item.id)}" role="button" tabindex="0" title="Click to open this ending">${mark}<div class="tile-copy"><strong>${esc(item.title ?? "")}</strong><p>${esc(item.tease)}</p></div></li>`;
          }
          return `<li class="ending-tile unfound"><div class="silhouette" aria-hidden="true"></div><div class="tile-copy"><strong>Not found yet</strong><p>${esc(item.tease)}</p></div></li>`;
        })
        .join("");
      const badges = opts?.badgesFor?.(ep.id) ?? [];
      const badgeRow = badges.length
        ? `<p class="story-badges">${badges.map((b) => `<span class="story-badge" title="Badge earned in this story"><span aria-hidden="true">${esc(b.icon)}</span> ${esc(b.name)}</span>`).join("")}</p>`
        : "";
      const have = new Set(opts?.rawFoundFor?.(ep.id) ?? []);
      const others = ep.endings.filter((e) => isCollapseEnding(e) && have.has(e.id));
      const otherTiles = others
        .map((e) => {
          const art = opts?.artFor?.(ep.id, e.id, e.collapseMeter);
          const mark = art ? `<img class="ending-thumb" src="${esc(art)}" alt="">` : `<div class="ending-mark" aria-hidden="true">◉</div>`;
          return `<li class="ending-tile found" data-ending-open="${esc(ep.id)}|${esc(e.id)}" role="button" tabindex="0" title="Click to open this ending">${mark}<div class="tile-copy"><strong>${esc(e.title)}</strong></div></li>`;
        })
        .join("");
      const otherBlock = others.length
        ? `<h4>Other endings you have reached</h4><p class="records-note">These happen when the clan runs out of something. They are not counted above.</p><ul class="album-grid">${otherTiles}</ul>`
        : "";
      const cards = opts?.cardsFor?.(ep.id) ?? [];
      const cardBlock = cards.length
        ? `<h4>History cards from this story</h4><ul class="album-grid">${cards
            .map((c) => `<li><button type="button" class="history-tile found" data-history-card="${esc(c.id)}"><span class="history-kicker">${esc(c.kicker)}</span><strong>${esc(c.title)}</strong></button></li>`)
            .join("")}</ul>`
        : "";
      return `<div class="album-episode">
        ${opts?.compact ? "" : `<h3>${esc(ep.title)}</h3>`}
        <p class="album-count">Endings found: ${album.found} of ${album.total}</p>
        ${badgeRow}
        ${hint}
        <ul class="album-grid">${tiles}</ul>
        ${otherBlock}
        ${cardBlock}
      </div>`;
    })
    .join("");
  if (opts?.compact) return `<section class="records-section story-detail">${blocks}</section>`;
  return `<section class="records-section" id="records-endings">
    <h2>Endings collection</h2>
    <p class="records-note">Grey shapes are still waiting. Play again to find another way the story can close. Titles stay hidden until you have reached them.</p>
    ${blocks}
  </section>`;
}
