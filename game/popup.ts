import type { Profile } from "./profiles";

/**
 * Hover shows a small card next to the avatar after a short delay; click pins it as a larger card
 * (Esc, ×, or a click outside closes it). Elements opt in with data-profile="<key>".
 * `lookup` returns the profile (or null) and the avatar image url, if any.
 */
export function installProfilePopups(
  lookup: (key: string) => { profile: Profile; image: string | null } | null,
): void {
  const pop = document.createElement("div");
  pop.id = "profile-pop";
  pop.setAttribute("role", "dialog");
  pop.hidden = true;
  document.body.appendChild(pop);
  let pinned = false;
  let timer: number | null = null;

  const fill = (key: string, big: boolean): boolean => {
    const r = lookup(key);
    if (!r) return false;
    const p = r.profile;
    pop.className = `${big ? "pinned" : "hover"} status-${p.status}`;
    pop.innerHTML = `${big ? `<button class="pop-close" aria-label="Close">×</button>` : ""}
      <div class="pop-head">
        ${p.kind === "term" ? "" : r.image ? `<img class="pop-img" src="${r.image}" alt="">` : `<div class="pop-img blank"></div>`}
        <div><strong>${p.name}</strong><div class="pop-sub">${p.subtitle}${p.status !== "alive" ? ` · ${p.status}` : ""}</div></div>
      </div>
      ${p.lines.map((l) => `<p>${l}</p>`).join("")}
      ${big ? "" : `<p class="pop-hint">Click for more</p>`}`;
    return true;
  };
  const place = (el: HTMLElement) => {
    pop.hidden = false;
    const r = el.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const below = r.bottom + 8;
    const top = below + pop.offsetHeight > window.innerHeight ? Math.max(8, r.top - pop.offsetHeight - 8) : below;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };
  const hide = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    pinned = false;
    pop.hidden = true;
  };
  const target = (e: Event) => (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-profile]") ?? null;

  document.addEventListener("mouseover", (e) => {
    if (pinned) return;
    const el = target(e);
    if (!el) return;
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!pinned && fill(el.dataset.profile!, false)) place(el);
    }, 180);
  });
  document.addEventListener("mouseout", (e) => {
    if (pinned || !target(e)) return;
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    pop.hidden = true;
  });
  // A word inside a choice button must open its card, not pick the choice: handle it first and stop the click.
  document.addEventListener(
    "click",
    (e) => {
      const v = (e.target as HTMLElement).closest<HTMLElement>(".vocab");
      if (!v || !v.closest("button") || !fill(v.dataset.profile!, true)) return;
      e.stopPropagation();
      e.preventDefault();
      pinned = true;
      place(v);
    },
    true,
  );
  document.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest(".pop-close")) return hide();
    const el = target(e);
    if (el && fill(el.dataset.profile!, true)) {
      pinned = true;
      place(el);
      return;
    }
    if (pinned && !(e.target as HTMLElement).closest("#profile-pop")) hide();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pinned) {
      hide();
      e.stopPropagation();
    }
  }, true);
  document.addEventListener("focusin", (e) => {
    const el = target(e);
    if (el && !pinned && fill(el.dataset.profile!, false)) place(el);
  });
  window.addEventListener("scroll", () => !pinned && (pop.hidden = true), true);
}
