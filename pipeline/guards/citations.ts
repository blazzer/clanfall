/**
 * Guardrail layer 3 (SPEC §17.2): reveal citation check, and the brief's quote check. Deterministic.
 * Every reveal sentence must cite grounding passages, and every number and proper name in the sentence must
 * appear in one of the cited passages. LLM judges can add problems on top; they can never clear these.
 */
import type { Episode } from "../../schema/episode";
import type { GroundingFile } from "../ground";
import type { Issue } from "../validate";
import { checkableTokens, containsWord, sentences, stems } from "./text";

/** In-world words that may appear in a reveal sentence without a citation (clan names, cast names). */
function inWorldNames(ep: Episode): Set<string> {
  const s = new Set<string>();
  const add = (t: string) => t.split(/[^A-Za-z]+/).filter(Boolean).forEach((w) => s.add(w.toLowerCase()));
  for (const f of ep.factions) {
    add(f.name);
    if (f.leader) add(f.leader.name);
  }
  for (const c of ep.companions ?? []) add(c.name);
  return s;
}

export function revealFields(ep: Episode): { path: string; text: string }[] {
  return [
    { path: "whatHappened", text: ep.reveal.whatHappened },
    { path: "whatTheyCouldntKnow", text: ep.reveal.whatTheyCouldntKnow },
    ...Object.keys(ep.reveal.beatNotes)
      .sort()
      .map((k) => ({ path: `beatNotes.${k}`, text: ep.reveal.beatNotes[k]! })),
  ];
}

export function revealCitationIssues(ep: Episode, g: GroundingFile | null, required: boolean): Issue[] {
  const issues: Issue[] = [];
  const err = (code: string, message: string, path?: string) =>
    issues.push({ level: "error", code, message, ...(path ? { path } : {}) });
  const cites = ep.reveal.citations;
  if (!cites) {
    if (required) err("reveal.cite.missing", "reveal.citations is required for new episodes (SPEC §17.2 layer 3)");
    return issues;
  }
  if (!g) {
    err("reveal.cite.grounding", "reveal.citations present but pipeline/grounding/<topic>/passages.json is missing");
    return issues;
  }
  const byId = new Map(g.passages.map((p) => [p.id, p]));
  const own = inWorldNames(ep);
  for (const { path, text } of revealFields(ep)) {
    const sents = sentences(text);
    const list = cites[path];
    if (!list) {
      err("reveal.cite.field", `No citations for reveal.${path}`, `reveal.${path}`);
      continue;
    }
    if (list.length !== sents.length) {
      err("reveal.cite.count", `reveal.${path} has ${sents.length} sentences but ${list.length} citation lists`, `reveal.${path}`);
      continue;
    }
    sents.forEach((sent, i) => {
      const ids = list[i]!;
      const where = `reveal.${path}[${i}]`;
      // A sentence with no checkable facts and no cites is allowed only if it states no facts (e.g. "In real life there was no truce." still names nothing).
      const { numbers, names } = checkableTokens(sent);
      if (ids.length === 0) {
        if (numbers.length || names.filter((n) => !own.has(n.toLowerCase())).length) {
          err("reveal.cite.uncited", `Sentence states facts but cites nothing: "${sent}"`, where);
        }
        return;
      }
      const passages = ids.map((id) => byId.get(id));
      ids.forEach((id, k) => {
        if (!passages[k]) err("reveal.cite.unknown", `Unknown passage id ${id}`, where);
        else if (passages[k]!.suspicious) err("reveal.cite.suspicious", `Passage ${id} was flagged as instruction-like and cannot be cited`, where);
      });
      const corpus = passages.filter(Boolean).map((p) => p!.text).join("\n");
      for (const n of numbers) {
        const bare = n.replace(/,/g, "");
        if (!corpus.includes(n) && !corpus.replace(/,/g, "").includes(bare)) {
          err("reveal.cite.number", `"${n}" is not in the cited passages (${ids.join(", ")})`, where);
        }
      }
      for (const name of names) {
        if (own.has(name.toLowerCase())) continue;
        if (!stems(name).some((s) => containsWord(corpus, s) || corpus.toLowerCase().includes(s))) {
          err("reveal.cite.name", `"${name}" is not in the cited passages (${ids.join(", ")})`, where);
        }
      }
    });
  }
  for (const k of Object.keys(cites)) {
    if (!revealFields(ep).some((f) => f.path === k)) err("reveal.cite.field", `citations key ${k} is not a reveal field`);
  }
  // Every source must be an article in the grounding set.
  const urls = new Set(g.articles.map((a) => a.url));
  for (const s of ep.reveal.sources) {
    if (!urls.has(s.url)) err("reveal.source.ungrounded", `Source ${s.url} is not in the grounding set`);
  }
  return issues;
}

type Cite = { passage?: string; quote?: string; file?: string };

/** The brief must cite a passage id and a verbatim quote of ≤ 15 words for every fact (SPEC §17.2 layer 2). */
export function briefCitationIssues(brief: unknown, g: GroundingFile): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map(g.passages.map((p) => [p.id, p]));
  let count = 0;
  const walk = (o: unknown, path: string) => {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${path}[${i}]`));
    if (!o || typeof o !== "object") return;
    const r = o as Record<string, unknown>;
    if (path.endsWith(".cite") || path.endsWith("cite")) {
      const c = r as Cite;
      count += 1;
      const p = c.passage ? byId.get(c.passage) : undefined;
      if (!p) issues.push({ level: "error", code: "brief.cite.passage", message: `Unknown or missing passage id ${c.passage ?? "(none)"}`, path });
      else if (!c.quote || !p.text.includes(c.quote))
        issues.push({ level: "error", code: "brief.cite.quote", message: `Quote not found verbatim in ${c.passage}: "${c.quote ?? ""}"`, path });
      else if (c.quote.split(/\s+/).length > 15)
        issues.push({ level: "error", code: "brief.cite.long", message: "Quote longer than 15 words", path });
      else if (p.suspicious)
        issues.push({ level: "error", code: "brief.cite.suspicious", message: `Passage ${c.passage} is flagged instruction-like`, path });
    }
    for (const [k, v] of Object.entries(r)) walk(v, path ? `${path}.${k}` : k);
  };
  walk(brief, "");
  if (count === 0) issues.push({ level: "error", code: "brief.cite.none", message: "The brief cites nothing" });
  return issues;
}
