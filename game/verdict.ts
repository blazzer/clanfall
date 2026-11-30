import type { Episode, MeterKey } from "../schema/episode";
import type { GameState } from "../engine";
import { result } from "../engine";
import { meterLabel } from "./labels";
import { METER_DANGER } from "./hints";

export type Tier = "lose" | "win" | "master";

export type Verdict = {
  tier: Tier;
  headline: string;
  /** One or two plain sentences on what happened, in kid words. */
  why: string;
  /** Pixel badge shown beside the headline. */
  badge: string;
  score: number;
  history: number;
  /** Null when the episode has no history comparison (tutorial) or the clan collapsed. */
  beatHistory: boolean | null;
  stars: 0 | 1 | 2 | 3;
};

const RAN_OUT: Record<MeterKey, string> = {
  food: "The clan ran out of Prey, and hungry cats left the dens.",
  unity: "Unity ran out. The clan split into pieces that would not follow you.",
  strength: "The Borders were lost. Rivals walked straight into your territory.",
  honor: "The Code was broken too many times. No cat trusted your word any more.",
};

/** Plain-language verdict for the end screen. Pure. */
export function verdictFor(ep: Episode, state: GameState): Verdict {
  const r = result(ep, state);
  const history = ep.computed?.historyScore ?? 0;
  const meter = r.ending.collapseMeter;
  const collapsed = Boolean(meter || r.ending.collapse);
  const fell = Boolean(r.ending.leaderFalls);
  if (collapsed || fell) {
    const why = collapsed
      ? `${meter ? RAN_OUT[meter] : "The clan fell apart."} The ${meter ? meterLabel(meter) : "clan"} hit zero on turn ${state.turn} of ${ep.turns}.`
      : `You fell on turn ${state.turn} of ${ep.turns}, before the story was over. Your clan has to go on without you.`;
    return { tier: "lose", headline: "Uh-oh, you lose.", why, badge: "☠", score: r.score, history, beatHistory: null, stars: 0 };
  }
  const beatScore = !ep.tutorial && r.score > history;
  // Beating history on points is not enough: the ending must also be a good one (positive bonus).
  const beat = beatScore && goodEnding(r.ending);
  if (beat) {
    return {
      tier: "master",
      headline: "Master strategist!",
      why: `You did better than the cats in the true story did. You scored ${r.score}; history managed ${history.toFixed(0)}.`,
      badge: "♛",
      score: r.score,
      history,
      beatHistory: true,
      stars: 3,
    };
  }
  const shaky = winShakiness(state);
  const why = beatScore
    ? `You scored ${r.score} against history's ${history.toFixed(0)}, but "${r.ending.title}" is not a good ending. Aim for a better ending to be a Master strategist.`
    : shaky === "whisker"
    ? "A meter almost ran out on the last turn, but you held on."
    : ep.tutorial
      ? "You got the clan through the whole story."
      : `You got the clan through to the end. History scored ${history.toFixed(0)} and you scored ${r.score}, so there is still a better way to play it.`;
  return {
    tier: "win",
    headline: winHeadlineFor(shaky),
    why,
    badge: "★",
    score: r.score,
    history,
    beatHistory: ep.tutorial ? null : false,
    stars: 2,
  };
}

/** A good ending is one the game rewards: a positive bonus, and no collapse or fallen leader. */
export function goodEnding(e: { bonus: number; collapse?: boolean; collapseMeter?: string; leaderFalls?: boolean }): boolean {
  return e.bonus > 0 && !e.collapse && !e.collapseMeter && !e.leaderFalls;
}

export type WinShakiness = "whisker" | "cost" | "barely" | null;

/** How close a surviving run came to falling apart. Does not change star math. */
export function winShakiness(state: GameState): WinShakiness {
  if (state.lastChanceOnFinalTurn) return "whisker";
  if (state.deadCompanions.length || state.turnedCompanions.length) return "cost";
  if (Object.values(state.meters).some((v) => v <= METER_DANGER)) return "barely";
  return null;
}

export function winHeadlineFor(shaky: WinShakiness): string {
  if (shaky === "whisker") return "You held on by a whisker";
  if (shaky === "cost") return "You survived, but at a cost";
  if (shaky === "barely") return "You made it... just barely";
  return "Congratulations, you've made it!";
}
