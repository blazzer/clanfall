import type { Effects, Episode, MeterKey } from "../schema/episode";
import type { GameState } from "../engine";
import { meterLabel } from "./labels";
import type { HintsPref } from "./storage";

export type HintLevel = "full" | "icons" | "off";

/** Auto: first run is full previews, second run is icons only, later runs are off. */
export function hintLevel(
  pref: HintsPref,
  priorAttempts: number,
  forceFull = false,
): HintLevel {
  if (forceFull) return "full";
  if (pref === "off") return "off";
  if (pref === "on") return "full";
  if (priorAttempts <= 0) return "full";
  if (priorAttempts === 1) return "icons";
  return "off";
}

const METER_ORDER: MeterKey[] = ["food", "unity", "strength", "honor"];

/** First-run hints show at most this many effects, plus the danger flag. */
export const MAX_PREVIEW_EFFECTS = 3;

type PreviewBit = { text: string; score: number };

function delayedHasPayoff(fx: Effects): boolean {
  const delayed = fx.delayed?.effects;
  if (!delayed) return false;
  if (Object.values(delayed.meters ?? {}).some((d) => d > 0)) return true;
  if (Object.values(delayed.trust ?? {}).some((d) => d > 0)) return true;
  if (Object.values(delayed.relations ?? {}).some((d) => d > 0)) return true;
  return false;
}

function socialScores(fx: Effects): { up: number; down: number } {
  let up = 0;
  let down = 0;
  for (const d of Object.values(fx.relations ?? {})) {
    if (d > 0) up = Math.max(up, d);
    if (d < 0) down = Math.max(down, -d);
  }
  for (const d of Object.values(fx.trust ?? {})) {
    if (d > 0) up = Math.max(up, d);
    if (d < 0) down = Math.max(down, -d);
  }
  return { up, down };
}

function sumPositive(values: Iterable<number>): number {
  let n = 0;
  for (const d of values) if (d > 0) n += d;
  return n;
}

function sumNegative(values: Iterable<number>): number {
  let n = 0;
  for (const d of values) if (d < 0) n += -d;
  return n;
}

function delayedPayoffScore(fx: Effects): number {
  const delayed = fx.delayed?.effects;
  if (!delayed) return 0;
  return (
    sumPositive(Object.values(delayed.meters ?? {})) +
    sumPositive(Object.values(delayed.trust ?? {})) +
    sumPositive(Object.values(delayed.relations ?? {}))
  );
}

/**
 * A Prey drain is a generosity trade-off only when a kind upside (Unity, a
 * friend's trust, or a delayed payoff) outweighs the social harm. Unity up
 * alone is not enough if cats and clans are more upset than glad — that
 * catches punitive choices like "Punish the watch-cats".
 */
export function generosityKind(fx: Effects): "friends" | "later" | null {
  if ((fx.meters?.food ?? 0) >= 0) return null;
  if ((fx.kill ?? []).length) return null;
  const unity = fx.meters?.unity ?? 0;
  const trustUp = sumPositive(Object.values(fx.trust ?? {}));
  const trustDown = sumNegative(Object.values(fx.trust ?? {}));
  const relUp = sumPositive(Object.values(fx.relations ?? {}));
  const relDown = sumNegative(Object.values(fx.relations ?? {}));
  const delayed = delayedPayoffScore(fx);
  const kindUpside = unity > 0 || trustUp > 0 || delayed > 0;
  if (!kindUpside) return null;
  const positives = Math.max(0, unity) + trustUp + relUp + delayed;
  const negatives = trustDown + relDown;
  if (positives <= negatives) return null;
  return unity > 0 || trustUp > 0 ? "friends" : "later";
}

/**
 * Short first-run hint: at most 2–3 of the biggest effects, direction only, in kid words.
 * Relations and trust collapse to one line each way. Always keeps the "a cat could fall" flag.
 * A generosity trade-off (Prey down now, but Unity, trust, or a delayed payoff up) is one line
 * so a kind choice does not look like a purely bad drain.
 */
export function consequencePreview(fx: Effects, ep: Episode): string {
  return consequencePreviewList(fx, ep).join(", ");
}

/** The same hint as separate parts, so each can be drawn as its own framed chip. */
export function consequencePreviewList(fx: Effects, _ep: Episode): string[] {
  const social = socialScores(fx);
  const foodDelta = fx.meters?.food ?? 0;
  const payoff = delayedHasPayoff(fx);
  const generous = generosityKind(fx);

  const bits: PreviewBit[] = [];

  if (generous) {
    const text =
      generous === "later"
        ? "Prey down now, this may pay off later"
        : "Prey down now, friends remember";
    const upside = Math.max(fx.meters?.unity ?? 0, social.up, payoff ? 8 : 0);
    bits.push({ text, score: Math.abs(foodDelta) + upside });
  }

  for (const k of METER_ORDER) {
    const d = fx.meters?.[k];
    if (!d) continue;
    if (generous && (k === "food" || (k === "unity" && d > 0))) continue;
    bits.push({
      text: `${meterLabel(k)} ${d > 0 ? "up" : "down"}`,
      score: Math.abs(d),
    });
  }

  if (social.down) bits.push({ text: "someone will be upset", score: social.down });
  if (social.up && !generous) bits.push({ text: "a friend will be glad", score: social.up });

  bits.sort((a, b) => b.score - a.score || a.text.localeCompare(b.text));
  const picked: string[] = [];
  for (const bit of bits) {
    if (picked.length >= MAX_PREVIEW_EFFECTS) break;
    if (!picked.includes(bit.text)) picked.push(bit.text);
  }

  if ((fx.kill ?? []).length && !picked.includes("a cat could fall")) {
    picked.push("a cat could fall");
  }
  if (payoff && !generous && !picked.some((line) => /pay off later/.test(line))) {
    picked.push("This may pay off later");
  }
  return picked;
}

/** Changes at or under this size can be marked even in Normal with hints off. */
export const SMALL_SHIFT = 15;

function arrow(delta: number): string {
  return delta > 0 ? "▲" : "▼";
}

export type IconHintOpts = {
  /** Show up/down arrows on every marked meter or relation. */
  arrows?: boolean;
  /** When arrows is false, still arrow (and show) shifts with |delta| <= SMALL_SHIFT. */
  smallArrows?: boolean;
};

function includeDelta(delta: number, opts: IconHintOpts): { show: boolean; arrow: boolean } {
  if (opts.arrows) return { show: true, arrow: true };
  if (opts.smallArrows && Math.abs(delta) <= SMALL_SHIFT) return { show: true, arrow: true };
  if (opts.smallArrows) return { show: false, arrow: false };
  return { show: true, arrow: false };
}

/** Icon marks. Optionally add ▲/▼ so a quiet drain is not invisible. */
export function consequenceIcons(fx: Effects, ep: Episode, opts: IconHintOpts = {}): string {
  return consequenceIconList(fx, ep, opts).join(" ");
}

export function consequenceIconList(fx: Effects, ep: Episode, opts: IconHintOpts = {}): string[] {
  const bits: string[] = [];
  for (const k of METER_ORDER) {
    const d = fx.meters?.[k];
    if (!d) continue;
    const { show, arrow: withArrow } = includeDelta(d, opts);
    if (!show) continue;
    bits.push(`◆${meterLabel(k)}${withArrow ? arrow(d) : ""}`);
  }
  for (const id of Object.keys(fx.relations ?? {}).sort()) {
    const d = fx.relations![id]!;
    const { show, arrow: withArrow } = includeDelta(d, opts);
    if (!show) continue;
    const name = ep.factions.find((f) => f.id === id)?.name ?? id;
    bits.push(`◇${name}${withArrow ? arrow(d) : ""}`);
  }
  for (const id of Object.keys(fx.trust ?? {}).sort()) {
    const d = fx.trust![id]!;
    const { show, arrow: withArrow } = includeDelta(d, opts);
    if (!show) continue;
    const name = ep.companions?.find((c) => c.id === id)?.name ?? id;
    bits.push(`♥${name}${withArrow ? arrow(d) : ""}`);
  }
  if ((fx.kill ?? []).length) bits.push("✕");
  return bits;
}

/** Each hint part is its own framed chip (alternating shades) so they read as separate things, not one smear. */
export function chipsHtml(parts: string[]): string {
  return parts.map((t) => `<span class="hint-chip">${t}</span>`).join("");
}

export function hintMarkup(
  fx: Effects,
  ep: Episode,
  level: HintLevel,
  opts?: { difficulty?: "easy" | "normal" },
): string {
  const easy = opts?.difficulty === "easy";
  if (level === "full") {
    const parts = consequencePreviewList(fx, ep);
    return parts.length ? `<span class="hints hint-full">${chipsHtml(parts)}</span>` : "";
  }
  if (level === "icons" || easy) {
    const parts = consequenceIconList(fx, ep, { arrows: true });
    return parts.length ? `<span class="hints">${chipsHtml(parts)}</span>` : "";
  }
  const small = consequenceIconList(fx, ep, { smallArrows: true });
  return small.length ? `<span class="hints hint-small">${chipsHtml(small)}</span>` : "";
}

export const METER_DANGER = 20;
/** Urgent pulse when a meter is a whisker from zero. */
export const METER_CRITICAL = 2;

export type MeterAlarm = { key: MeterKey; level: "danger" | "critical" };

export function meterAlarms(meters: GameState["meters"]): MeterAlarm[] {
  const out: MeterAlarm[] = [];
  for (const k of METER_ORDER) {
    const v = meters[k];
    if (v <= 0) continue;
    if (v <= METER_CRITICAL) out.push({ key: k, level: "critical" });
    else if (v <= METER_DANGER) out.push({ key: k, level: "danger" });
  }
  return out;
}

/** In-world advisor line when a meter is low. Empty when all meters are safe. */
export function advisorWarning(ep: Episode, state: GameState): string {
  const alarms = meterAlarms(state.meters);
  if (!alarms.length) return "";
  const worst = alarms.find((a) => a.level === "critical") ?? alarms[0]!;
  const name = meterLabel(worst.key);
  const speaker =
    ep.companions?.find(
      (c) =>
        !state.deadCompanions.includes(c.id) && !state.turnedCompanions.includes(c.id),
    )?.name ?? "Your deputy";
  if (worst.level === "critical") {
    return `${speaker}: ${name} is almost gone. One more hard choice could end this.`;
  }
  if (alarms.length > 1) {
    const names = alarms.map((a) => meterLabel(a.key)).join(", ");
    return `${speaker}: ${names} are running low. A hard hit now could collapse the clan.`;
  }
  return `${speaker}: ${name} is running low. A hard hit now could collapse the clan.`;
}
