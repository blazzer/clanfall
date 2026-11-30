/**
 * House rule for the "A true story from ___" line (intro.trueStoryFrom). Exact figures like "2044 years ago" feel
 * falsely precise, so the age is rounded:
 *   - event before 1900 (incl. BC): nearest hundred years      ("about 2,100 years ago", "about 200 years ago")
 *   - event in the 20th century (1900-1999): nearest ten years ("about 60 years ago")
 *   - event in 2000 or later: nearest five years, never "0"   ("about 25 years ago")
 * The phrase is always "about N years ago", with a thousands separator from 1,000 up.
 * The reference year is fixed so the stored text and the test agree; bump it when the game is re-dated.
 */
export const REFERENCE_YEAR = 2026;

/** First year in a reveal.when string. BC years come back negative: "281-275 BC" -> -281, "May to July 1787" -> 1787. */
export function eventYear(when: string): number | null {
  const m = /(\d{1,4})/.exec(when.replace(/(\d),(\d)/g, "$1$2"));
  if (!m) return null;
  const n = Number(m[1]);
  return /\bBC\b/i.test(when) ? -n : n;
}

export function yearsAgoPhrase(year: number, now = REFERENCE_YEAR): string {
  const age = now - year;
  const step = year < 1900 ? 100 : year < 2000 ? 10 : 5;
  const rounded = Math.max(step, Math.round(age / step) * step);
  return `about ${rounded.toLocaleString("en-US")} years ago`;
}
