/**
 * Guardrail layer 5 (SPEC §10, §17.2): no real names in-world ("allegory leak"). Deterministic.
 * Beyond banned.txt and the reveal maps, any proper noun that the grounding text uses mid-sentence (Rome,
 * Tarentum, Cineas, ...) is banned from in-world text unless it is also one of the episode's own in-world names.
 */
import type { Episode } from "../../schema/episode";
import type { GroundingFile } from "../ground";
import type { Issue } from "../validate";
import { containsWord, isStopWord } from "./text";

/** Ordinary words that are often capitalised mid-sentence in Wikipedia text but are not names. */
const COMMON = new Set(
  "the a an and of in on at to for by with from as is was were be king queen battle war city river sea island lake mount mountain hill hills north south east west northern southern eastern western great old new first second third last bay gulf strait cape fort lord lady sir saint st council senate army navy league republic empire kingdom state states people one two three day night spring summer autumn winter january february march april may june july august september october november december i ii iii iv v vi bc ad ce bce greek roman elder younger".split(
    " ",
  ),
);

export function groundingNames(g: GroundingFile): Set<string> {
  const names = new Set<string>();
  // Words the sources also use in lower case ("harbor", "middle", "order") are ordinary words, not names.
  const lower = new Set<string>();
  for (const p of g.passages) for (const m of p.text.matchAll(/\b[a-z]{3,}\b/g)) lower.add(m[0]);
  for (const p of g.passages) {
    // Capitalised words that do not start a sentence.
    for (const m of p.text.matchAll(/(?<![.!?:;"“(]\s?)(?<!^)\b([A-Z][a-z]{2,}(?:[A-Z][a-z]+)?)\b/g)) {
      const w = m[1]!;
      if (!COMMON.has(w.toLowerCase()) && !isStopWord(w) && !lower.has(w.toLowerCase())) names.add(w);
    }
  }
  return names;
}

export function realNamesFromReveal(ep: Episode): string[] {
  const parts = [
    ...Object.values(ep.reveal.factionMap),
    ...Object.values(ep.reveal.companionMap ?? {}),
    ep.reveal.realEvent,
    ep.reveal.where,
  ];
  const out = new Set<string>();
  for (const p of parts) {
    for (const w of p.split(/[^A-Za-zÀ-ÿ'-]+/)) {
      if (w.length >= 3 && /^[A-Z]/.test(w) && !COMMON.has(w.toLowerCase())) out.add(w);
    }
  }
  return [...out];
}

function ownWords(ep: Episode): Set<string> {
  const s = new Set<string>();
  const add = (t: string) => t.split(/[^A-Za-z]+/).filter(Boolean).forEach((w) => s.add(w.toLowerCase()));
  for (const f of ep.factions) {
    add(f.name);
    if (f.leader) add(f.leader.name);
  }
  for (const c of ep.companions ?? []) add(c.name);
  for (const g of ep.intro?.glossary ?? []) add(g.term);
  return s;
}

/** In-world text of an episode, including intro and leader blurbs (the validator's list predates them). */
export function inWorldStrings(ep: Episode): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [{ path: "title", text: ep.title }];
  const i = ep.intro;
  if (i) {
    out.push({ path: "intro.premise", text: i.premise }, { path: "intro.goal", text: i.goal }, { path: "intro.yourClan", text: i.yourClan.blurb });
    if (i.yourClan.background) out.push({ path: "intro.yourClan.background", text: i.yourClan.background });
    if (i.you) out.push({ path: "intro.you", text: i.you });
    if (i.map) out.push({ path: "intro.map", text: i.map });
    if (i.tagline) out.push({ path: "intro.tagline", text: i.tagline });
    for (const r of i.rivals) out.push({ path: `intro.rivals.${r.factionId}`, text: r.blurb });
    for (const g of i.glossary ?? []) out.push({ path: `glossary.${g.term}`, text: `${g.term}: ${g.meaning}` });
  }
  for (const f of ep.factions) {
    out.push({ path: `factions.${f.id}.name`, text: f.name });
    if (f.leader) {
      out.push({ path: `factions.${f.id}.leader`, text: [f.leader.name, f.leader.blurb, f.leader.background].filter(Boolean).join(". ") });
    }
  }
  for (const c of ep.companions ?? []) {
    out.push({ path: `companion.${c.id}`, text: [c.name, c.memorial, c.blurb, c.background, c.motive, c.turnLine].filter(Boolean).join(". ") });
  }
  for (const card of [...ep.beats, ...ep.pool]) {
    out.push({ path: `${card.id}.text`, text: card.text });
    if (card.plain) out.push({ path: `${card.id}.plain`, text: card.plain });
    for (const ch of card.choices) {
      out.push({ path: `${card.id}.${ch.id}`, text: [ch.label, ch.after, ch.plain, ch.why, ch.effects.delayed?.text].filter(Boolean).join(". ") });
    }
  }
  for (const e of ep.endings) out.push({ path: `ending.${e.id}`, text: `${e.title}. ${e.text}` });
  for (const a of ep.attacks ?? []) for (const [k, t] of Object.entries(a.text)) if (t) out.push({ path: `attack.${a.id}.${k}`, text: t });
  return out;
}

export function allegoryLeakIssues(ep: Episode, g: GroundingFile | null, briefActorNames: string[] = []): Issue[] {
  const issues: Issue[] = [];
  const own = ownWords(ep);
  const hard = new Set([...realNamesFromReveal(ep), ...briefActorNames.flatMap((n) => n.split(/[^A-Za-z'-]+/)).filter((w) => w.length >= 3 && /^[A-Z]/.test(w) && !COMMON.has(w.toLowerCase()))]);
  const soft = g ? groundingNames(g) : new Set<string>();
  for (const { path, text } of inWorldStrings(ep)) {
    for (const name of [...new Set([...hard, ...soft])].sort()) {
      if (own.has(name.toLowerCase())) continue;
      // Reveal names match in any case; names found only in the sources must keep their capital ("middle" is fine).
      const hit = hard.has(name) ? containsWord(text, name) : new RegExp(`\\b${name}\\b`).test(text);
      if (hit) {
        issues.push({ level: "error", code: "leak.realName", message: `Real-world name "${name}" in in-world text`, path });
      }
    }
    // Adjective forms ("Pyrrhic", "Roman") of reveal names.
    for (const name of hard) {
      const stem = name.slice(0, Math.max(4, name.length - 2)).toLowerCase();
      for (const m of text.matchAll(/\b[A-Z][a-z]+\b/g)) {
        const w = m[0].toLowerCase();
        if (w !== name.toLowerCase() && w.startsWith(stem) && !own.has(w)) {
          issues.push({ level: "error", code: "leak.realNameForm", message: `"${m[0]}" looks like a form of the real name "${name}"`, path });
        }
      }
    }
  }
  return issues;
}
