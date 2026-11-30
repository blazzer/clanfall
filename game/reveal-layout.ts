import type { VocabTerm } from "./vocab";

/** Fields the readable reveal layout is allowed to use. No new facts. */
export type RevealLayoutSource = {
  id: string;
  tutorial?: boolean;
  factions: { id: string; name: string }[];
  companions?: { id: string; name: string }[];
  beats: { id: string }[];
  reveal: {
    mode?: "history" | "story";
    realEvent: string;
    when: string;
    where: string;
    whatHappened: string;
    whatTheyCouldntKnow: string;
    beatNotes: Record<string, string>;
    factionMap: Record<string, string>;
    companionMap?: Record<string, string>;
  };
};

export type TimelineItem = {
  id: string;
  /** A date or period copied from the existing note or `when`, if one is there. */
  when: string | null;
  text: string;
};

const MONTH =
  "January|February|March|April|May|June|July|August|September|October|November|December";
const DATE_RE = new RegExp(
  String.raw`\b(?:(?:early|mid|late)\s+)?(?:\d{1,2}\s+)?(?:${MONTH})(?:\s+\d{1,4})?(?:\s*BC)?\b|\b(?:early|mid|late)\s+\d{1,4}(?:\s*BC)?\b|\b\d{1,4}\s*–\s*\d{1,4}(?:\s*BC)?\b|\b\d{3,4}(?:\s*BC)?\b`,
  "i",
);

export function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const out: string[] = [];
  const re = /(?:(?<=[a-z0-9)])|(?<=\bBC)|(?<=\bAD)|(?<=\d))([.?!])\s+(?=[A-Z])/g;
  let last = 0;
  for (const m of trimmed.matchAll(re)) {
    const end = m.index! + m[1]!.length;
    const piece = trimmed.slice(last, end).trim();
    if (piece) out.push(piece);
    last = m.index! + m[0].length;
  }
  const tail = trimmed.slice(last).trim();
  if (tail) out.push(tail);
  return out.length ? out : [trimmed];
}

/** Group short sentences so each block stays brief. Joining with a space restores the source text. */
export function shortParagraphs(text: string, maxChars = 160): string[] {
  const sentences = splitSentences(text);
  if (!sentences.length) return [];
  const paras: string[] = [];
  let buf = "";
  for (const sentence of sentences) {
    if (!buf) {
      buf = sentence;
      continue;
    }
    if (buf.length + 1 + sentence.length <= maxChars) buf = `${buf} ${sentence}`;
    else {
      paras.push(buf);
      buf = sentence;
    }
  }
  if (buf) paras.push(buf);
  return paras;
}

export function dateInText(text: string): string | null {
  const m = text.match(DATE_RE);
  return m ? m[0] : null;
}

export function revealTimeline(ep: RevealLayoutSource): TimelineItem[] {
  const notes = ep.reveal.beatNotes ?? {};
  const items: TimelineItem[] = [];
  const seen = new Set<string>();
  for (const beat of ep.beats) {
    const text = notes[beat.id];
    if (!text) continue;
    seen.add(beat.id);
    items.push({ id: beat.id, when: dateInText(text), text });
  }
  for (const [id, text] of Object.entries(notes)) {
    if (seen.has(id) || !text) continue;
    items.push({ id, when: dateInText(text), text });
  }
  return items;
}

function isLongProperName(s: string): boolean {
  const text = s.trim();
  if (!text) return false;
  const words = text.split(/\s+/);
  const caps = words.filter((w) => /^[\p{Lu}]/u.test(w));
  if (caps.length >= 2 && text.length >= 8) return true;
  if (caps.length === 1 && text.length >= 12) return true;
  return false;
}

function looksLikeDescription(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (/^the\s/i.test(s)) return true;
  if (/\btutorial\b/i.test(s)) return true;
  if (s.includes("/")) return true;
  return false;
}

/** Distinct long forms of a mapped real name, longest first. No new names are invented. */
export function namePhrasesFrom(raw: string): string[] {
  if (looksLikeDescription(raw)) return [];
  const parts = new Set<string>();
  const add = (s: string) => {
    const t = s.trim();
    if (isLongProperName(t)) parts.add(t);
  };
  add(raw);
  const paren = raw.match(/\(([^)]+)\)/);
  if (paren) add(paren[1]!);
  const outside = raw.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (outside) add(outside);
  for (const p of [...parts]) {
    const untitled = p.replace(
      /^(President|Premier|Major|General|Emperor|Senator|Colonel|Admiral|Prime Minister)\s+/i,
      "",
    );
    if (untitled !== p) add(untitled);
    const words = p.split(/\s+/);
    if (words.length >= 3 && /^[\p{Lu}]/u.test(words[0]!) && /^[\p{Lu}]/u.test(words.at(-1)!)) {
      add(`${words[0]} ${words.at(-1)}`);
    }
  }
  return [...parts].sort((a, b) => b.length - a.length);
}

export function historyNameTerms(ep: RevealLayoutSource): VocabTerm[] {
  const out: VocabTerm[] = [];
  const seen = new Set<string>();
  const add = (raw: string, key: string) => {
    for (const text of namePhrasesFrom(raw)) {
      const k = text.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ text, key });
    }
  };
  for (const [id, real] of Object.entries(ep.reveal.factionMap)) add(real, `history:faction:${id}`);
  for (const [id, real] of Object.entries(ep.reveal.companionMap ?? {})) add(real, `history:companion:${id}`);
  // Unique long surnames from those same mapped names, so "Khrushchev" can match when the full name does not appear.
  const lastCounts = new Map<string, string[]>();
  for (const term of out) {
    const last = term.text.split(/\s+/).at(-1)!.toLowerCase();
    if (last.length < 6) continue;
    lastCounts.set(last, [...(lastCounts.get(last) ?? []), term.key]);
  }
  for (const term of [...out]) {
    const lastWord = term.text.split(/\s+/).at(-1)!;
    if (lastWord.length < 6) continue;
    const keys = lastCounts.get(lastWord.toLowerCase()) ?? [];
    if (new Set(keys).size !== 1) continue;
    if (seen.has(lastWord.toLowerCase())) continue;
    seen.add(lastWord.toLowerCase());
    out.push({ text: lastWord, key: term.key });
  }
  // If a longer phrase in the event title contains a mapped name, link it to the same entry.
  const eventPhrases = namePhrasesFrom(ep.reveal.realEvent.replace(/^Assassination of\s+/i, ""));
  for (const phrase of eventPhrases) {
    if (seen.has(phrase.toLowerCase())) continue;
    const hit = out.find((term) => phrase.toLowerCase().includes(term.text.toLowerCase()));
    if (!hit) continue;
    seen.add(phrase.toLowerCase());
    out.push({ text: phrase, key: hit.key });
  }

  // Multi-word names already written in the reveal, but missing from the maps: tooltip quotes that sentence only.
  const corpus = revealCorpus(ep);
  for (const phrase of properPhrasesIn(corpus)) {
    if (seen.has(phrase.toLowerCase())) continue;
    if (out.some((term) => phrase.toLowerCase() === term.text.toLowerCase())) continue;
    seen.add(phrase.toLowerCase());
    out.push({ text: phrase, key: `history:quote:${phrase}` });
  }

  return out.sort((a, b) => b.text.length - a.text.length);
}

function revealCorpus(ep: RevealLayoutSource): string {
  return [
    ep.reveal.realEvent,
    ep.reveal.whatHappened,
    ep.reveal.whatTheyCouldntKnow,
    ...Object.values(ep.reveal.beatNotes ?? {}),
  ].join(" ");
}

/** Multi-word capitalised names copied from existing reveal sentences. No new facts. */
export function properPhrasesIn(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const re = /\b[\p{Lu}][\p{L}.'-]+(?:\s+[\p{Lu}][\p{L}.'-]+)+\b/gu;
  for (const m of text.matchAll(re)) {
    const phrase = m[0];
    const k = phrase.toLowerCase();
    if (seen.has(k)) continue;
    if (phrase.split(/\s+/).length < 2) continue;
    seen.add(k);
    out.push(phrase);
  }
  return out;
}

function sentenceMentioning(ep: RevealLayoutSource, name: string): string | null {
  const sentences = [
    ...splitSentences(ep.reveal.whatHappened),
    ...splitSentences(ep.reveal.whatTheyCouldntKnow),
    ...Object.values(ep.reveal.beatNotes ?? {}).flatMap(splitSentences),
    ep.reveal.realEvent,
  ];
  const needle = name.toLowerCase();
  return sentences.find((s) => s.toLowerCase().includes(needle)) ?? null;
}

export function historyNameProfile(
  ep: RevealLayoutSource,
  key: string,
): { key: string; kind: "term"; name: string; subtitle: string; lines: string[]; status: "alive" } | null {
  const quote = /^history:quote:(.+)$/.exec(key);
  if (quote) {
    const name = quote[1]!;
    const story = ep.reveal.mode === "story" || Boolean(ep.tutorial);
    const line = sentenceMentioning(ep, name);
    if (!line) return null;
    return {
      key,
      kind: "term",
      name,
      subtitle: story ? "A name in this story" : "A name in this history",
      lines: [line],
      status: "alive",
    };
  }
  const m = /^history:(faction|companion):(.+)$/.exec(key);
  if (!m) return null;
  const kind = m[1];
  const id = m[2]!;
  const story = ep.reveal.mode === "story" || Boolean(ep.tutorial);
  if (kind === "faction") {
    const real = ep.reveal.factionMap[id];
    if (!real) return null;
    const inWorld = ep.factions.find((f) => f.id === id)?.name ?? id;
    return {
      key,
      kind: "term",
      name: real,
      subtitle: story ? "A name in this story" : "A name in this history",
      lines: [`${inWorld} in this ${story ? "story" : "episode"} stands for ${real}.`],
      status: "alive",
    };
  }
  const real = ep.reveal.companionMap?.[id];
  if (!real) return null;
  const inWorld = ep.companions?.find((c) => c.id === id)?.name ?? id;
  return {
    key,
    kind: "term",
    name: real,
    subtitle: story ? "A name in this story" : "A name in this history",
    lines: [`${inWorld} in this ${story ? "story" : "episode"} stands for ${real}.`],
    status: "alive",
  };
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function revealHistoryHtml(ep: RevealLayoutSource): string {
  const story = ep.reveal.mode === "story" || Boolean(ep.tutorial);
  const happened = shortParagraphs(ep.reveal.whatHappened)
    .map((p) => `<p>${esc(p)}</p>`)
    .join("");
  const unknown = shortParagraphs(ep.reveal.whatTheyCouldntKnow)
    .map((p) => `<p>${esc(p)}</p>`)
    .join("");
  const items = revealTimeline(ep);
  const timeline = items.length
    ? `<section class="reveal-timeline">
        <h3>${story ? "How the story went" : "A short timeline"}</h3>
        <ol>${items
          .map((item) => {
            const label = item.when ? `<span class="when">${esc(item.when)}</span>` : "";
            return `<li>${label}<p>${esc(item.text)}</p></li>`;
          })
          .join("")}</ol>
      </section>`
    : "";
  return `<div class="reveal-lede">
      <p class="reveal-event"><strong>${esc(ep.reveal.realEvent)}</strong></p>
      <p class="reveal-when">${esc(ep.reveal.when)}</p>
      <p class="reveal-where">${esc(ep.reveal.where)}</p>
    </div>
    <div class="reveal-history vscope">${happened}</div>
    ${timeline}
    <section class="reveal-unknown">
      <h3>${story ? "What you couldn't know at first" : "They couldn't know"}</h3>
      <div class="reveal-history vscope">${unknown}</div>
    </section>`;
}
