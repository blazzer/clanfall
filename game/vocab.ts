import type { Episode } from "../schema/episode";
import type { WorldVocab } from "../schema/vocabulary";
import type { Profile } from "./profiles";
import { relationMood } from "./roster";
import type { GameState } from "../engine";

/** One thing the game can underline. `key` is the data-profile key the popup opens. */
export type VocabTerm = { text: string; key: string };
export type Segment = { text: string; key?: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Everything underlinable in one episode: episode glossary words, cast names, clan names, then the
 * world vocabulary. Earlier sources win when two share the same text, so an episode can
 * redefine a world word.
 */
export function vocabTerms(ep: Episode, world: WorldVocab): VocabTerm[] {
  const out: VocabTerm[] = [];
  const seen = new Set<string>();
  const add = (text: string | undefined, key: string) => {
    if (!text) return;
    const k = text.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ text, key });
  };
  (ep.intro?.glossary ?? []).forEach((g, i) => add(g.term, `term:ep:${i}`));
  for (const c of ep.companions ?? []) add(c.name, `companion:${c.id}`);
  for (const f of ep.factions) {
    if (f.leader) add(f.leader.name, `leader:${f.id}`);
    add(f.name, `clan:${f.id}`);
  }
  world.forEach((w, i) => {
    add(w.term, `term:world:${i}`);
    for (const form of w.forms) add(form, `term:world:${i}`);
  });
  return out;
}

/**
 * Returns a function that splits text into plain and linked segments. Only the first match of each
 * thing in one call is linked (`seen` is per text block), so a block that says "clan" ten times is not a wall of underlines.
 */
export function makeMatcher(terms: VocabTerm[]): (text: string, seen?: Set<string>) => Segment[] {
  if (terms.length === 0) return (t) => [{ text: t }];
  const byLower = new Map(terms.map((t) => [t.text.toLowerCase(), t.key]));
  const alts = [...terms].sort((a, b) => b.text.length - a.text.length).map((t) => escape(t.text));
  const re = new RegExp(`(?<![\\p{L}\\p{N}-])(${alts.join("|")})(?:s|es)?(?![\\p{L}\\p{N}-])`, "giu");
  return (text, seen = new Set()) => {
    const segs: Segment[] = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      const key = byLower.get(m[1]!.toLowerCase());
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const start = m.index!;
      if (start > last) segs.push({ text: text.slice(last, start) });
      segs.push({ text: m[0], key });
      last = start + m[0].length;
    }
    if (last < text.length) segs.push({ text: text.slice(last) });
    return segs;
  };
}

/** Profile for the `term:*` and `clan:*` keys. Companions and leaders go through buildProfile. */
export function vocabProfile(ep: Episode, state: GameState, key: string, world: WorldVocab): Profile | null {
  const parts = key.split(":");
  if (parts[0] === "term") {
    const i = Number(parts[2]);
    if (parts[1] === "ep") {
      const g = ep.intro?.glossary?.[i];
      return g ? { key, kind: "term", name: g.term, subtitle: "A word in this story", lines: [g.meaning], status: "alive" } : null;
    }
    const w = world[i];
    return w ? { key, kind: "term", name: w.term, subtitle: "A word in the cat world", lines: [w.meaning], status: "alive" } : null;
  }
  if (parts[0] === "clan") {
    const f = ep.factions.find((x) => x.id === parts[1]);
    if (!f) return null;
    const mine = f.id === "player";
    const blurb = mine
      ? (ep.intro?.yourClan.background ?? ep.intro?.yourClan.blurb)
      : ep.intro?.rivals.find((r) => r.factionId === f.id)?.blurb;
    const lines = [blurb ?? `${f.name}.`];
    if (!mine) {
      if (f.leader) lines.push(`Led by ${f.leader.name}.`);
      lines.push(`Toward you: ${relationMood(state.relations[f.id] ?? f.startRelation ?? 0)}.`);
    }
    return { key, kind: "clan", name: f.name, subtitle: mine ? "Your clan" : "Another clan", lines, status: "alive" };
  }
  return null;
}
