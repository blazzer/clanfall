/** Small text helpers shared by the deterministic guards. Pure functions, no I/O. */

/** Split prose into sentences. Keeps quoted exclamations inside their sentence. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let buf = "";
  let inQuote = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    buf += c;
    if (c === '"' || c === "“" || c === "”") inQuote = !inQuote;
    const next = text[i + 1];
    const prev = text[i - 1];
    const ends = c === "." || c === "!" || c === "?" || (!inQuote && (c === '"' || c === "”") && /[.!?]/.test(prev ?? ""));
    if (!inQuote && ends && (next === undefined || next === " ")) {
      // Do not split after common abbreviations like "BC." inside a sentence: only split before a capital.
      const rest = text.slice(i + 1).trimStart();
      if (rest === "" || /^[A-Z"“(]/.test(rest)) {
        out.push(buf.trim());
        buf = "";
      }
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

const STOP = new Set(
  [
    "A", "An", "And", "As", "At", "After", "Back", "But", "By", "Each", "Even", "For", "From", "He", "Her", "His",
    "How", "If", "In", "It", "Its", "Many", "Most", "No", "Not", "Now", "Of", "On", "One", "Only", "Or", "She",
    "So", "Some", "That", "The", "Their", "Then", "There", "These", "They", "This", "Those", "To", "Today", "Two",
    "Three", "Under", "We", "What", "When", "Where", "While", "Who", "Why", "With", "Without", "You", "Your",
    "Yet", "Later", "Soon", "Instead", "Still", "Both", "Before", "During", "Once", "Here", "Over",
    "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
    "BC", "AD", "King", "Queen", "General", "Senate", "Another", "Every", "Nobody", "Nothing", "People",
  ].map((w) => w.toLowerCase()),
);

/** Facts that must be traceable: years and other numbers, and capitalised names (not sentence-initial stop words). */
export function checkableTokens(sentence: string): { numbers: string[]; names: string[] } {
  const numbers = [...new Set(sentence.match(/\b\d[\d,]*(?:\.\d+)?\b/g) ?? [])];
  const names: string[] = [];
  // Multi-word capitalised runs ("Appius Claudius") are checked word by word, which is stricter.
  for (const m of sentence.matchAll(/\b[A-Z][a-zA-Z'’-]+\b/g)) {
    const w = m[0].replace(/['’]s$/, "");
    if (STOP.has(w.toLowerCase())) continue;
    if (w.length < 3) continue;
    names.push(w);
  }
  return { numbers, names: [...new Set(names)] };
}

/** Case-insensitive whole-word containment. */
export function containsWord(haystack: string, word: string): boolean {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^A-Za-z0-9])${esc}(?:$|[^A-Za-z0-9])`, "i").test(haystack);
}

/** A crude stem so "Romans" matches "Roman" and "Sicilians" matches "Sicilian". */
export function stems(word: string): string[] {
  const w = word.toLowerCase();
  const out = [w];
  if (w.endsWith("ians")) out.push(w.slice(0, -1), w.slice(0, -4) + "y");
  if (w.endsWith("es")) out.push(w.slice(0, -2));
  if (w.endsWith("s")) out.push(w.slice(0, -1));
  return out;
}

export function isStopWord(w: string): boolean {
  return STOP.has(w.toLowerCase());
}
