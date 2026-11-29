/** Mulberry32 — pure seeded PRNG. Returns [0, 1). */
export function mulberry32(state: number): { value: number; next: number } {
  let t = (state + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const next = t >>> 0;
  const value = ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  return { value, next };
}

export function nextInt(state: number, maxExclusive: number): { value: number; next: number } {
  const r = mulberry32(state);
  return { value: Math.floor(r.value * maxExclusive), next: r.next };
}
