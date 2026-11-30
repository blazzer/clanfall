/**
 * Stay-in-character proofread (Stan, Nov 2026: "boy-king" slipped into a cat episode; it should be "kit-leader").
 * Scans every player-facing string for real-world words listed in pipeline/glossary.json and suggests the in-world word.
 * Reveal text, review/computed data and intro.trueStoryFrom are real history by design and are never scanned.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Issue } from "../validate";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export interface GlossaryTerm { real: string; cat: string; fix: boolean; allow?: string[]; caseSensitive?: boolean; why?: string }
export interface Glossary { terms: GlossaryTerm[] }
export interface VoiceException { kind: "voice"; episodeId: string; term: string; path?: string; decidedBy: string; date: string; reason: string }
export interface VoiceHit { path: string; term: GlossaryTerm; match: string; text: string }

const SKIP_TOP = new Set(["reveal", "review", "computed", "schemaVersion", "id"]);
const SKIP_KEYS = new Set(["id", "speaker", "speakerCompanion", "trueStoryFrom", "art", "image", "icon", "sound", "flag", "flags", "faction", "target", "companion"]);
const BOT_DECIDER = /^(agent|bot|autopilot|llm|ai|model|claude|grok|stan-delegated)\b/i;

export function loadGlossary(path = join(ROOT, "pipeline/glossary.json")): Glossary {
  return JSON.parse(readFileSync(path, "utf8")) as Glossary;
}

/** Voice exceptions recorded by a person in pipeline/content-exceptions.json (entries with kind "voice"). */
export function loadVoiceExceptions(path = join(ROOT, "pipeline/content-exceptions.json")): VoiceException[] {
  if (!existsSync(path)) return [];
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown[];
  return raw.filter((x): x is VoiceException => {
    const v = x as Partial<VoiceException>;
    return v?.kind === "voice" && typeof v.episodeId === "string" && typeof v.term === "string" && typeof v.decidedBy === "string" && !BOT_DECIDER.test(v.decidedBy.trim());
  });
}

/** Every player-facing string in an episode, with a dotted path. */
export function playerTexts(ep: unknown): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  const walk = (v: unknown, path: string, key: string) => {
    if (typeof v === "string") {
      if (/^[a-z0-9_.-]+$/.test(v)) return; // identifiers, not prose
      out.push({ path, text: v });
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${path}[${(x as { id?: string })?.id ?? i}]`, key));
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (SKIP_KEYS.has(k) || k === "effects" || k === "conditions") continue;
        walk(x, path ? `${path}.${k}` : k, k);
      }
    }
  };
  for (const [k, v] of Object.entries(ep as Record<string, unknown>)) if (!SKIP_TOP.has(k)) walk(v, k, k);
  return out;
}

function esc(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
/** Whole word: letters, digits and hyphens count as part of a word, so "boy-king" never matches "king" and "shell-money" never matches "money". */
export function termRegex(t: GlossaryTerm): RegExp {
  return new RegExp(`(?<![A-Za-z0-9-])${esc(t.real)}(?![A-Za-z0-9-])`, t.caseSensitive ? "g" : "gi");
}

function maskAllowed(text: string, t: GlossaryTerm): string {
  let s = text;
  for (const a of t.allow ?? []) s = s.replace(new RegExp(esc(a), "g"), (m) => "#".repeat(m.length));
  return s;
}

export function voiceHits(ep: unknown, g: Glossary = loadGlossary()): VoiceHit[] {
  const hits: VoiceHit[] = [];
  for (const { path, text } of playerTexts(ep)) {
    for (const t of g.terms) {
      for (const m of maskAllowed(text, t).matchAll(termRegex(t))) hits.push({ path, term: t, match: m[0], text });
    }
  }
  return hits;
}

/** Warnings for drafts; errors for approved episodes unless a person recorded a voice exception. */
export function voiceIssues(ep: { id: string; review: { status: string } }, g?: Glossary, exceptions: VoiceException[] = loadVoiceExceptions()): Issue[] {
  const approved = ep.review.status === "approved";
  return voiceHits(ep, g).flatMap((h) => {
    const excused = exceptions.some((x) => x.episodeId === ep.id && x.term.toLowerCase() === h.term.real.toLowerCase() && (!x.path || x.path === h.path));
    if (excused) return [];
    return [{
      level: approved ? ("error" as const) : ("warning" as const),
      code: "voice.realWord",
      message: `Breaks character: "${h.match}" -> in-world "${h.term.cat}"${h.term.fix ? " (auto-fixable: npm run proofread -- " + ep.id + " --fix)" : ""}`,
      path: h.path,
    }];
  });
}

export function matchCase(src: string, rep: string, title = false): string {
  if (src.length > 1 && src === src.toUpperCase() && /[A-Z]/.test(src)) return rep.toUpperCase();
  if (!/^[A-Z]/.test(src)) return rep;
  const words = src.split(/[- ]/);
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  // Boy-King -> Kit-Leader; Queen -> Leader; King -> Clan-leader
  if (title || (words.length > 1 && words.every((w) => /^[A-Z]/.test(w)))) return rep.split(/([- ])/).map((w, i) => (i % 2 === 0 ? cap(w) : w)).join("");
  return cap(rep);
}

/** Apply the auto-fixable glossary replacements to one string (whole word, case-preserving, allow-phrases kept). */
export function fixText(text: string, g: Glossary = loadGlossary(), title = false): string {
  let s = text;
  for (const t of g.terms) {
    if (!t.fix) continue;
    const masked = maskAllowed(s, t);
    let out = "";
    let last = 0;
    for (const m of masked.matchAll(termRegex(t))) {
      out += s.slice(last, m.index) + matchCase(s.slice(m.index!, m.index! + m[0].length), t.cat, title);
      last = m.index! + m[0].length;
    }
    s = out + s.slice(last);
  }
  return s;
}

/** Fix every player-facing string in a raw episode object in place; returns the changes. */
export function fixEpisode(raw: Record<string, unknown>, g: Glossary = loadGlossary()): { path: string; before: string; after: string }[] {
  const changes: { path: string; before: string; after: string }[] = [];
  const walk = (obj: Record<string, unknown> | unknown[], path: string) => {
    for (const [k, v] of Object.entries(obj)) {
      if (!Array.isArray(obj) && (SKIP_KEYS.has(k) || k === "effects" || k === "conditions")) continue;
      if (!path && SKIP_TOP.has(k)) continue;
      const p = Array.isArray(obj) ? `${path}[${(v as { id?: string })?.id ?? k}]` : path ? `${path}.${k}` : k;
      if (typeof v === "string") {
        if (/^[a-z0-9_.-]+$/.test(v)) continue;
        const f = fixText(v, g, /\.(title|name)$/.test(p));
        if (f !== v) {
          changes.push({ path: p, before: v, after: f });
          (obj as Record<string, unknown>)[k as never] = f;
        }
      } else if (v && typeof v === "object") walk(v as Record<string, unknown>, p);
    }
  };
  walk(raw, "");
  return changes;
}
