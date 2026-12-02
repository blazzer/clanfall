/**
 * Which stories can award each per-story badge, and which endings count as "matching history". Derived by simulation
 * from the approved episodes and committed as episodes/badge-stories.json (tests/badge-stories.test.ts fails when it is
 * stale). Regenerate with: npx tsx pipeline/badge-stories.ts --write
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { choose, currentCard, isOver, newGame, type GameState } from "../engine";
import { EpisodeSchema, type Episode } from "../schema/episode";
import { friendsWithEveryone, keptFriends } from "../game/achievements";
import { isCollapseEnding } from "../game/endings-album";
import { runPolicy } from "./simulate";

export type BadgeStories = {
  "leader-falls": string[];
  "kept-a-friend": string[];
  "friends-with-everyone": string[];
  "matched-history": string[];
  /** Endings the history-following player reaches in at least HISTORY_SHARE of runs (collapses never count). */
  historyEndings: Record<string, string[]>;
};

export const HISTORY_SEEDS = 200;
export const HISTORY_SHARE = 0.1;

/** A mixed random / relationship-greedy player, to find out whether a badge can be earned in a story at all. */
export function playMixed(ep: Episode, seed: number): GameState {
  let s = newGame(ep, seed * 7919);
  let r = (seed * 2654435761) >>> 0;
  while (!isOver(s)) {
    const c = currentCard(ep, s);
    if (!c) break;
    r = (r * 1664525 + 1013904223) >>> 0;
    let idx = r % c.choices.length;
    if (((r >>> 8) % 10) < 6) {
      let best = -1e9;
      c.choices.forEach((ch, i) => {
        const sc =
          Object.values(ch.effects.relations ?? {}).reduce((a, b) => a + b, 0) +
          Object.values(ch.effects.trust ?? {}).reduce((a, b) => a + b, 0) * 0.5;
        if (sc > best) {
          best = sc;
          idx = i;
        }
      });
    }
    s = choose(ep, s, idx);
  }
  return s;
}

export function historyEndingsOf(ep: Episode): string[] {
  const counts = new Map<string, number>();
  for (let i = 0; i < HISTORY_SEEDS; i++) {
    const r = runPolicy(ep, (i * 2654435761) >>> 0, "history");
    counts.set(r.endingId, (counts.get(r.endingId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([id, n]) => n / HISTORY_SEEDS >= HISTORY_SHARE && !isCollapseEnding(ep.endings.find((e) => e.id === id) ?? { id }))
    .map(([id]) => id)
    .sort();
}

export function computeBadgeStories(eps: Episode[]): BadgeStories {
  const out: BadgeStories = { "leader-falls": [], "kept-a-friend": [], "friends-with-everyone": [], "matched-history": [], historyEndings: {} };
  for (const ep of [...eps].sort((a, b) => a.id.localeCompare(b.id))) {
    if (ep.endings.some((e) => e.leaderFalls && !isCollapseEnding(e))) out["leader-falls"].push(ep.id);
    let kept = false;
    let friends = false;
    const canKeep = Boolean(ep.companions?.some((c) => c.canTurn && c.historicallyTurned));
    for (let seed = 1; seed <= 1500 && ((canKeep && !kept) || !friends); seed++) {
      const s = playMixed(ep, seed);
      if (canKeep && !kept && keptFriends(ep, s).length) kept = true;
      if (!friends && friendsWithEveryone(ep, s)) friends = true;
    }
    if (kept) out["kept-a-friend"].push(ep.id);
    if (friends) out["friends-with-everyone"].push(ep.id);
    const h = historyEndingsOf(ep);
    out.historyEndings[ep.id] = h;
    if (h.length) out["matched-history"].push(ep.id);
  }
  return out;
}

export function loadApproved(dir = new URL("../episodes/approved/", import.meta.url).pathname): Episode[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))))
    .filter((e) => e.review.status === "approved");
}

if (process.argv[1]?.endsWith("badge-stories.ts") && process.argv.includes("--write")) {
  const data = computeBadgeStories(loadApproved());
  writeFileSync(new URL("../episodes/badge-stories.json", import.meta.url).pathname, JSON.stringify(data, null, 2) + "\n");
  console.log(JSON.stringify(data, null, 2));
}
