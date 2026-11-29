/** Flesch-Kincaid grade level. No external deps. */
export function fleschKincaidGrade(text: string): number {
  const sentences = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w));
  const wordCount = Math.max(1, words.length);
  let syllables = 0;
  for (const w of words) {
    syllables += countSyllables(w);
  }
  syllables = Math.max(1, syllables);
  return 0.39 * (wordCount / sentences) + 11.8 * (syllables / wordCount) - 15.59;
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = cleaned.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}
