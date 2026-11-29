import type { Meters } from "../schema/episode";

/** Negative meter deltas on easy are multiplied by this (rounded toward zero). */
export const EASY_NEGATIVE_METER_SCALE = 0.6;

/** Each meter starts this much higher on easy (then clamped 0–100). */
export const EASY_START_METER_BONUS = 10;

function clampMeter(n: number): number {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

export function scaleEasyMeterDelta(delta: number): number {
  if (delta >= 0) return delta;
  return Math.trunc(delta * EASY_NEGATIVE_METER_SCALE);
}

export function applyEasyStartMeters(meters: Meters): Meters {
  return {
    food: clampMeter(meters.food + EASY_START_METER_BONUS),
    unity: clampMeter(meters.unity + EASY_START_METER_BONUS),
    strength: clampMeter(meters.strength + EASY_START_METER_BONUS),
    honor: clampMeter(meters.honor + EASY_START_METER_BONUS),
  };
}