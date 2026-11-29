import type { MeterKey } from "../schema/episode";

/** Player is always cats; labels stay in-world prey/code language. */
const CAT: Record<MeterKey, string> = {
  food: "Prey",
  unity: "Unity",
  strength: "Borders",
  honor: "Code",
};

export function meterLabel(key: MeterKey, _species?: string): string {
  return CAT[key];
}

/** Speaker roles in words a young reader knows. */
const SPEAKER: Record<string, string> = { envoy: "messenger", kit: "young kit" };
export function speakerLabel(role: string): string {
  return SPEAKER[role] ?? role;
}
