/** Pure musical identity per episode (no audio APIs, so tests and the root tsconfig can use it). */
const MODES: number[][] = [
  [0, 2, 3, 5, 7, 8, 10], // aeolian
  [0, 2, 3, 5, 7, 9, 10], // dorian
  [0, 1, 3, 5, 7, 8, 10], // phrygian
  [0, 2, 3, 5, 7, 8, 11], // harmonic minor
];
const PROGRESSIONS: number[][] = [
  [0, 5, 3, 4],
  [0, 3, 5, 4],
  [0, 6, 5, 6],
  [0, 4, 5, 3],
  [0, 2, 3, 4],
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Theme = { root: number; mode: number[]; prog: number[]; bpm: number; arp: number[]; seed: number };

/** Pure: the musical identity of an episode. Exported for tests. */
export function themeFor(id: string): Theme {
  const seed = hash(id);
  const r = rng(seed);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)]!;
  const arp = Array.from({ length: 8 }, () => Math.floor(r() * 5));
  return { root: 45 + Math.floor(r() * 8), mode: pick(MODES), prog: pick(PROGRESSIONS), bpm: 62 + Math.floor(r() * 16), arp, seed };
}

