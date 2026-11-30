import type { MeterKey } from "../schema/episode";

export type MeterChange = { key: MeterKey; dir: "up" | "down"; amount: number };

const KEYS: MeterKey[] = ["food", "unity", "strength", "honor"];

/** Which meters moved after a choice, and which way. Shown only after the choice, never before. */
export function meterChanges(prev: Record<MeterKey, number> | null, next: Record<MeterKey, number>): MeterChange[] {
  if (!prev) return [];
  return KEYS.flatMap((key) => {
    const d = next[key] - prev[key];
    return d === 0 ? [] : [{ key, dir: d > 0 ? ("up" as const) : ("down" as const), amount: Math.abs(d) }];
  });
}
