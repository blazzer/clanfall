/**
 * Feasibility / calibration simulation for faction attacks, on the real engine.
 *   npx tsx scripts/sim-attacks.ts <episode-id> [seeds] [rules.json]
 * Without rules.json it uses the episode's own `attacks`. With one, that array replaces them (for what-if runs).
 * Prints leader-fall rates for: random play, the historical path, a "keeper" (always the most pleasing choice to other clans),
 * a "hide" player (historical until the last beat, then the stay-home choice), and a "reactive" player (historical until warned,
 * then the choice that helps the angry clan most), each with and without the rules.
 */
import { readFileSync } from "node:fs";
import { choose, currentCard, isOver, mulberry32, newGame, result, type GameState } from "../engine";
import { EpisodeSchema, type Episode } from "../schema/episode";

export type Ctx = { warned: string[]; state: GameState };
export type Picker = (cardId: string, n: number, rv: number, ctx: Ctx) => number;
export type Run = { leaderFell: boolean; byAttack: boolean; collapsed: boolean; score: number; warned: boolean; attacked: boolean; gap: number | null; outcomes: string[]; warnedFactions: string[] };

export function play(ep: Episode, seed: number, pick: Picker): Run {
  let s = newGame(ep, seed);
  let rng = mulberry32((seed ^ 0xabcdef) >>> 0).next;
  const run: Run = { leaderFell: false, byAttack: false, collapsed: false, score: 0, warned: false, attacked: false, gap: null, outcomes: [], warnedFactions: [] };
  let warnTurn: number | null = null;
  while (!isOver(s)) {
    const card = currentCard(ep, s)!;
    const rv = mulberry32(rng);
    rng = rv.next;
    const idx = pick(card.id, card.choices.length, rv.value, { warned: Object.keys(s.armed ?? {}), state: s });
    s = choose(ep, s, idx);
    for (const e of s.events) {
      if (e.kind === "warning") {
        run.warned = true;
        run.warnedFactions.push(e.factionId);
        warnTurn ??= e.turn;
      }
      if (e.kind === "attack") {
        run.attacked = true;
        run.outcomes.push(e.outcome);
        run.gap ??= warnTurn === null ? null : e.turn - warnTurn;
        if (e.outcome === "leader" || e.outcome === "both") run.byAttack = true;
      }
    }
  }
  const r = result(ep, s);
  run.collapsed = Boolean(r.ending.collapse || r.ending.collapseMeter);
  run.score = r.score;
  run.leaderFell = Boolean(r.ending.leaderFalls);
  return run;
}

export const seedsOf = (n: number) => Array.from({ length: n }, (_, i) => (i * 2654435761) >>> 0);

export function pickers(ep: Episode) {
  const cards = [...ep.beats, ...ep.pool];
  const find = (id: string) => cards.find((c) => c.id === id)!;
  const hist: Picker = (card, n) => Math.min(Math.max(0, find(card).choices.findIndex((x) => x.historical)), n - 1);
  const rnd: Picker = (_c, n, rv) => Math.floor(rv * n);
  const relSum = (c: Episode["beats"][number]["choices"][number], factions?: string[]) =>
    (factions ?? Object.keys(c.effects.relations ?? {})).reduce((a, f) => a + (c.effects.relations?.[f] ?? 0), 0);
  const best = (card: string, factions?: string[]) => {
    let bi = 0;
    let bv = -Infinity;
    find(card).choices.forEach((c, i) => {
      const v = relSum(c, factions);
      if (v > bv) {
        bv = v;
        bi = i;
      }
    });
    return bi;
  };
  const keeper: Picker = (card) => best(card);
  const reactive: Picker = (card, n, rv, ctx) => {
    if (ctx.warned.length === 0) return hist(card, n, rv, ctx);
    const factions = ctx.warned.map((id) => ep.attacks?.find((a) => a.id === id)?.faction).filter((x): x is string => Boolean(x));
    return best(card, factions);
  };
  const last = Math.max(...ep.beats.map((b) => b.turn));
  const hide: Picker = (card, n, rv, ctx) => {
    const b = ep.beats.find((x) => x.id === card);
    if (b && b.turn === last) {
      const i = b.choices.findIndex((x) => /stay|hide|wait/.test(x.id));
      if (i >= 0) return i;
    }
    return hist(card, n, rv, ctx);
  };
  return { hist, rnd, keeper, reactive, hide };
}

export function summary(ep: Episode, seeds: number[], p: Picker) {
  const runs = seeds.map((s) => play(ep, s, p));
  const n = runs.length;
  const f = (g: (r: Run) => boolean) => runs.filter(g).length / n;
  return {
    fell: f((r) => r.leaderFell),
    byAttack: f((r) => r.byAttack),
    collapsed: f((r) => r.collapsed),
    warned: f((r) => r.warned),
    attacked: f((r) => r.attacked),
    warnNoAttack: f((r) => r.warned && !r.attacked),
    score: runs.reduce((a, r) => a + r.score, 0) / n,
    gaps: runs.map((r) => r.gap).filter((g): g is number => g !== null),
    outcomes: runs.flatMap((r) => r.outcomes),
  };
}

export function allCombos(ep: Episode): Record<string, number>[] {
  const beats = [...ep.beats].sort((a, b) => a.turn - b.turn);
  const out: Record<string, number>[] = [];
  const rec = (i: number, cur: Record<string, number>) => {
    if (i >= beats.length) return void out.push({ ...cur });
    for (let c = 0; c < beats[i]!.choices.length; c++) {
      cur[beats[i]!.id] = c;
      rec(i + 1, cur);
    }
  };
  rec(0, {});
  return out;
}
export const fixedPicker = (combo: Record<string, number>): Picker => (card, n, rv) => (card in combo ? Math.min(combo[card]!, n - 1) : Math.floor(rv * n));

const pct = (x: number) => `${(100 * x).toFixed(0)}%`.padStart(4);

if (process.argv[1]?.endsWith("sim-attacks.ts")) {
  const id = process.argv[2] ?? "caesar-4-ides";
  const seeds = seedsOf(Number(process.argv[3] ?? 300));
  const base = EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${id}.json`, "utf8")));
  const whatIf = process.argv[4] ? { ...base, attacks: JSON.parse(readFileSync(process.argv[4], "utf8")) as Episode["attacks"] } : base;
  // A what-if rule may name an ending the episode does not have yet: add a stand-in so the run is meaningful.
  const withRules: Episode = {
    ...whatIf,
    endings: [
      ...whatIf.endings,
      ...(whatIf.attacks ?? [])
        .filter((a) => !whatIf.endings.some((e) => e.id === a.leaderEnding))
        .map((a) => ({ id: a.leaderEnding, title: "You fell", text: "You fell.", bonus: -20, leaderFalls: true })),
    ],
  };
  const only = new Set((withRules.attacks ?? []).map((a) => a.leaderEnding));
  const without = { ...withRules, attacks: undefined, endings: withRules.endings.filter((e) => !only.has(e.id)) };
  const P = pickers(withRules);
  console.log(`== ${id} (${seeds.length} seeds)  rules: ${(withRules.attacks ?? []).map((a) => `${a.faction}<=${a.strainedAt}${a.hostileAt !== undefined ? `/${a.hostileAt}` : ""} from t${a.fromTurn ?? 1} protector=${a.protector}`).join("; ")}`);
  console.log("policy        | leader falls: without -> with (by attack) | collapse | warned | warned, no attack");
  for (const [name, p] of Object.entries(P)) {
    const a = summary(without, seeds, p);
    const b = summary(withRules, seeds, p);
    console.log(`${name.padEnd(13)} |  ${pct(a.fell)} -> ${pct(b.fell)} (${pct(b.byAttack)})            | ${pct(b.collapsed)}     | ${pct(b.warned)}   | ${pct(b.warnNoAttack)}`);
  }
  const rs = summary(withRules, seeds, P.rnd);
  const outc: Record<string, number> = {};
  for (const o of rs.outcomes) outc[o] = (outc[o] ?? 0) + 1;
  console.log("random attacks:", JSON.stringify(outc), "turns from warning to attack: min", Math.min(...rs.gaps, 99), "mean", (rs.gaps.reduce((a, b) => a + b, 0) / Math.max(1, rs.gaps.length)).toFixed(1));
  const combos = allCombos(withRules);
  const ok = (e: Episode) => combos.filter((c) => { const s = summary(e, seeds.slice(0, 60), fixedPicker(c)); return s.fell <= 0.2 && s.collapsed <= 0.2; }).length;
  console.log(`beat-choice combinations where the leader survives >=80% without collapse: without ${ok(without)} -> with ${ok(withRules)} (of ${combos.length}; the last two beats are alternatives)`);
}
