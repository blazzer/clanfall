/**
 * Display order of a card's choices (blind-run fix, 30 Nov 2026). Episode files tend to list the historical
 * choice first, so a player who always taps the top button used to survive almost every run (100% on three
 * episodes) and reached the best ending 57-76% of the time on two drafts. The game now shows choices in an
 * order that depends only on the run's seed and the card id: stable within a run (rewind and re-render show
 * the same order), different between runs, and it never touches the engine's PRNG, so outcomes are unchanged.
 */
function hash32(s: string, seed: number): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A permutation of 0..n-1: position k on screen shows choice order[k]. */
export function choiceOrder(seed: number, cardId: string, n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let x = hash32(cardId, seed) || 1;
  for (let i = n - 1; i > 0; i--) {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    const j = x % (i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}
