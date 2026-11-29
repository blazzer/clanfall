import type { Episode } from "../schema/episode";
import type { GameState } from "../engine";

export type CompanionStatus = "alive" | "fallen" | "turned";

export function companionStatus(
  state: GameState,
  id: string,
): CompanionStatus {
  if (state.deadCompanions.includes(id)) return "fallen";
  if (state.turnedCompanions.includes(id)) return "turned";
  return "alive";
}

/** Trust band for UI — never foreshadow; only reflect current trust. */
export function trustMood(trust: number): "steady" | "wavering" | "bitter" {
  if (trust >= 55) return "steady";
  if (trust >= 30) return "wavering";
  return "bitter";
}

export type RelationMood = "friendly" | "warm" | "wary" | "cold" | "hostile";

/** Trust is shown for companions who can turn, and for anyone who protects the leader from a clan (their standing matters). */
export function showsTrust(ep: Episode, companionId: string): boolean {
  const c = ep.companions?.find((x) => x.id === companionId);
  return Boolean(c?.canTurn) || (ep.attacks ?? []).some((a) => a.protector === companionId);
}

/** Five bands so a moderate change shows up. Relations run -100..100. */
export function relationMood(value: number): RelationMood {
  if (value >= 40) return "friendly";
  if (value >= 15) return "warm";
  if (value > -15) return "wary";
  if (value > -40) return "cold";
  return "hostile";
}

/** Same icon everywhere: roster, fall screen, ending, story so far. */
export const STATUS_ICON: Record<CompanionStatus, string> = { alive: "✓", fallen: "✕", turned: "⚡" };
export const STATUS_WORD: Record<CompanionStatus, string> = {
  alive: "alive",
  fallen: "fallen",
  turned: "turned against you",
};

export function trendArrow(delta: number | undefined): string {
  if (!delta) return "";
  const cls = delta > 0 ? "up" : "down";
  const title = delta > 0 ? "better since last turn" : "worse since last turn";
  return `<span class="trend ${cls}" title="${title}">${delta > 0 ? "▲" : "▼"}</span>`;
}

function relationBar(rel: number): string {
  const pct = Math.round(((rel + 100) / 200) * 100);
  return `<span class="rel-bar" title="${rel}"><span style="left:${pct}%"></span></span>`;
}

export function renderRosterStrip(
  ep: Episode,
  state: GameState,
  opts?: { speakingId?: string | null; showTrust?: boolean },
): string {
  const companions = ep.companions ?? [];
  if (companions.length === 0) return "";
  const speaking = opts?.speakingId ?? null;
  const showTrust = opts?.showTrust !== false;
  const trend = state.trend ?? { relations: {}, trust: {} };

  const you = `<div class="roster-slot you" data-profile="you" data-status="alive" tabindex="0">
        <div class="roster-portrait" data-you="1" title="You"></div>
        <div class="roster-name">You</div>
        <div class="roster-mood">leader</div>
      </div>`;
  const slots = you + companions
    .map((c) => {
      const status = companionStatus(state, c.id);
      const trust = state.trust[c.id] ?? c.trust ?? 60;
      const mood =
        status === "alive"
          ? showsTrust(ep, c.id) && showTrust
            ? `${trustMood(trust)}${trendArrow(trend.trust[c.id])}`
            : `alive${trendArrow(trend.trust[c.id])}`
          : `${STATUS_ICON[status]} ${status}`;
      const hl = speaking === c.id ? " speaking" : "";
      return `<div class="roster-slot${hl}" data-companion="${c.id}" data-status="${status}" data-profile="companion:${c.id}" tabindex="0">
        <div class="roster-portrait" data-pelt="${c.id}" title="${c.name}"></div>
        <div class="roster-name">${c.name}</div>
        <div class="roster-mood">${mood}</div>
      </div>`;
    })
    .join("");

  const clans = ep.factions
    .filter((f) => f.id !== "player")
    .map((f) => {
      const rel = state.relations[f.id] ?? f.startRelation ?? 0;
      const mood = relationMood(rel);
      const leader = f.leader?.name ? ` · ${f.leader.name}` : "";
      const face = f.leader
        ? `<span class="roster-portrait clan-face" data-leaderface="${f.id}"></span>`
        : `<span class="roster-portrait clan-face"></span>`;
      const profile = f.leader ? ` data-profile="leader:${f.id}" tabindex="0"` : "";
      return `<div class="roster-clan" data-faction="${f.id}" data-mood="${mood}"${profile}>
        ${face}
        <div class="clan-name"><span class="clan-emblem"></span>${f.name}${leader}</div>
        <div class="clan-attitude"><span class="roster-mood">${mood}${trendArrow(trend.relations[f.id])}</span>${relationBar(rel)}</div>
      </div>`;
    })
    .join("");

  return `<div class="roster-strip">
    <div class="roster-companions">${slots}</div>
    <div class="roster-clans">${clans}</div>
  </div>`;
}

/** End-of-episode roll call: you, every companion, every rival clan, with the same icons as in play. */
export function renderFates(ep: Episode, state: GameState, leaderFell: boolean): string {
  const youStatus: CompanionStatus = leaderFell ? "fallen" : "alive";
  const you = `<div class="fate-card" data-status="${youStatus}" data-profile="you" tabindex="0">
      <div class="roster-portrait" data-you="1" data-status="${youStatus}"></div>
      <strong>You</strong>
      <div class="fate-status">${STATUS_ICON[youStatus]} ${leaderFell ? "you fell" : "you survived"}</div>
    </div>`;
  const comps = (ep.companions ?? [])
    .map((c) => {
      const st = companionStatus(state, c.id);
      const line = st === "fallen" ? c.memorial : st === "turned" ? (c.turnLine ?? "") : "";
      return `<div class="fate-card" data-status="${st}" data-profile="companion:${c.id}" tabindex="0">
        <div class="roster-portrait" data-pelt="${c.id}" data-status="${st}"></div>
        <strong>${c.name}</strong>
        <div class="fate-status">${STATUS_ICON[st]} ${STATUS_WORD[st]}</div>
        ${line ? `<p class="fate-line">${line}</p>` : ""}
      </div>`;
    })
    .join("");
  const clans = ep.factions
    .filter((f) => f.id !== "player")
    .map((f) => {
      const rel = state.relations[f.id] ?? f.startRelation ?? 0;
      const start = f.startRelation ?? 0;
      return `<div class="fate-card clan"${f.leader ? ` data-profile="leader:${f.id}" tabindex="0"` : ""}>
        ${f.leader ? `<div class="roster-portrait" data-leaderface="${f.id}"></div>` : ""}
        <strong>${f.name}</strong>
        <div class="fate-status">${relationMood(start)} → ${relationMood(rel)}</div>
        ${relationBar(rel)}
      </div>`;
    })
    .join("");
  return `<div class="fates"><h3>Who is still with you</h3><div class="fate-row">${you}${comps}</div>
    <h3>The other clans</h3><div class="fate-row">${clans}</div></div>`;
}
