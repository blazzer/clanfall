import { allBadges, badgeCount, isPerStory, storyCount, type BadgeState, type Wave } from "./achievements";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const day = (iso: string) => iso.slice(0, 10);

/** The badge shelf on the Records page. Earned badges are lit; locked ones say how to get them. */
export function badgesHtml(waves: Wave[], state: BadgeState): string {
  const { have, total } = badgeCount(waves, state);
  const defs = allBadges(waves);
  const tile = (d: (typeof defs)[number]) => {
    const when = state.earned[d.id];
    const c = isPerStory(d.id) ? storyCount(state, d.id) : null;
    const stories = c ? `<div class="badge-stories" data-badge-stories="${d.id}">${c.have} of ${c.total} ${c.total === 1 ? "story" : "stories"}</div>` : "";
    return `<div class="badge ${when ? "earned" : "locked"}" data-badge="${d.id}">
      <div class="badge-icon" aria-hidden="true">${d.icon}</div>
      <div><strong>${esc(d.name)}</strong><div class="badge-how">${esc(d.how)}</div>${stories}${when ? `<div class="badge-when">Earned ${day(when)}</div>` : ""}</div>
    </div>`;
  };
  const groups = [
    { title: "Any story", list: defs.filter((d) => d.wave === null) },
    ...waves.map((w) => ({ title: w.name, list: defs.filter((d) => d.wave === w.n) })),
  ];
  return `<section class="records-section badges" id="records-badges">
    <h2>Badges <span class="badge-count">${have} of ${total}</span></h2>
    ${groups.map((g) => `<h3>${esc(g.title)}</h3><div class="badge-grid">${g.list.map(tile).join("")}</div>`).join("")}
  </section>`;
}

/** The "you just earned" notice on the ending screen. */
export function newBadgesHtml(waves: Wave[], ids: string[]): string {
  if (!ids.length) return "";
  const defs = allBadges(waves);
  return `<div class="new-badges" role="status">${ids
    .map((id) => defs.find((d) => d.id === id))
    .filter((d): d is (typeof defs)[number] => Boolean(d))
    .map((d) => `<div class="new-badge"><span class="badge-icon" aria-hidden="true">${d.icon}</span> New badge: <strong>${esc(d.name)}</strong> <span class="badge-how">${esc(d.how)}</span></div>`)
    .join("")}</div>`;
}
