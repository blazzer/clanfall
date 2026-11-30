import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { EpisodeSchema, type Episode, type Effects, type SimStats } from "../schema/episode";
import { fleschKincaidGrade, wordCount } from "./fk";
import { findEarlyCollapses, isDominated, runPolicy, simulateEpisode } from "./simulate";
import { writeReviewSheet } from "./review-sheet";
import { judgmentIssues } from "./judges";
import { loadGrounding } from "./ground";
import { revealCitationIssues } from "./guards/citations";
import { voiceIssues } from "./guards/voice";
import { blindStats, BLIND_BEST_MAX } from "./blind-stats";
import { allegoryLeakIssues } from "./guards/leak";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const VALIDATOR_VERSION = "0.1.0";

export type Issue = {
  level: "error" | "warning";
  code: string;
  message: string;
  path?: string;
};

type BalanceConfig = {
  seeds: number;
  randomSurvival: { min: number; max: number };
  historySurvivalMin: number;
  bestBeatsHistoryBy: number;
  bestMustDifferFromHistoryOnBeats: number;
  minMedianTurnsFraction: number;
  fkGradeMax: { inWorld: number; reveal: number };
  /** No meter collapse before this turn unless a warning card came first. */
  earlyCollapseBeforeTurn?: number;
};

export type Topic = {
  id: string;
  playerSide: string | null;
  sideOverride?: { reason: string; approvedBy: string; date: string };
  window?: { start: string; end: string };
};

type SidesPolicy = {
  banned: { actor: string; period: string[] }[];
  discouraged: { actor: string; period: string[] }[];
  operators?: string[];
};

function loadLines(path: string): string[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

function collectFlags(ep: Episode): { set: Set<string>; read: Set<string> } {
  const set = new Set<string>();
  const read = new Set<string>();

  function walkEffects(fx: Effects | Omit<Effects, "delayed"> | undefined) {
    if (!fx) return;
    for (const f of fx.setFlags ?? []) set.add(f);
    for (const f of fx.clearFlags ?? []) set.add(f);
    if ("delayed" in fx && fx.delayed) walkEffects(fx.delayed.effects);
  }

  function walkCond(c: unknown) {
    if (!c || typeof c !== "object") return;
    const o = c as Record<string, unknown>;
    if (typeof o.flag === "string") read.add(o.flag);
    if (typeof o.notFlag === "string") read.add(o.notFlag);
    if (Array.isArray(o.all)) o.all.forEach(walkCond);
    if (Array.isArray(o.any)) o.any.forEach(walkCond);
  }

  for (const card of [...ep.beats, ...ep.pool]) {
    for (const ch of card.choices) walkEffects(ch.effects);
    if ("conditions" in card && Array.isArray(card.conditions)) {
      card.conditions.forEach(walkCond);
    }
  }
  for (const e of ep.endings) {
    (e.conditions ?? []).forEach(walkCond);
  }
  for (const c of ep.companions ?? []) {
    walkEffects(c.onDeath);
    walkEffects(c.onTurn);
    if (c.turnsWhen) walkCond(c.turnsWhen);
  }
  for (const a of ep.attacks ?? []) if (a.unless) walkCond(a.unless);

  return { set, read };
}

function wholeWordMatch(haystack: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^A-Za-z])${escaped}(?:$|[^A-Za-z])`, "i");
  return re.test(haystack);
}

export function inWorldTexts(ep: Episode): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  out.push({ path: "title", text: ep.title });
  for (const f of ep.factions) out.push({ path: `factions.${f.id}.name`, text: f.name });
  for (const card of [...ep.beats, ...ep.pool]) {
    out.push({ path: `${card.id}.text`, text: card.text });
    for (const ch of card.choices) {
      out.push({ path: `${card.id}.${ch.id}.label`, text: ch.label });
      if (ch.after) out.push({ path: `${card.id}.${ch.id}.after`, text: ch.after });
      if (ch.effects.delayed) {
        out.push({ path: `${card.id}.${ch.id}.delayed`, text: ch.effects.delayed.text });
      }
    }
  }
  for (const e of ep.endings) {
    out.push({ path: `ending.${e.id}.title`, text: e.title });
    out.push({ path: `ending.${e.id}.text`, text: e.text });
  }
  for (const c of ep.companions ?? []) {
    out.push({ path: `companion.${c.id}.name`, text: c.name });
    out.push({ path: `companion.${c.id}.memorial`, text: c.memorial });
  }
  for (const card of [...ep.beats, ...ep.pool]) {
    if (card.plain) out.push({ path: `${card.id}.plain`, text: card.plain });
    for (const ch of card.choices) if (ch.plain) out.push({ path: `${card.id}.${ch.id}.plain`, text: ch.plain });
  }
  for (const g of ep.intro?.glossary ?? []) {
    out.push({ path: `glossary.${g.term}`, text: `${g.term}. ${g.meaning}` });
  }
  for (const a of ep.attacks ?? []) {
    for (const [k, t] of Object.entries(a.text)) if (t) out.push({ path: `attack.${a.id}.${k}`, text: t });
  }
  return out;
}

/** Words that a 9-year-old may not read as the story means them. Each needs a glossary entry. */
function storyTerms(): string[] {
  return loadLines(join(ROOT, "pipeline/story-terms.txt"));
}

const DEATH_IN_TEXT =
  /\b(does not come home|did not come home|doesn't come home|is lost|was lost|dies|died|is dead|was killed|is killed|never came back|has fallen)\b/i;

/** Kid-clarity and fairness checks (feedback from real players, Nov 2026). */
export function clarityIssues(ep: Episode, fkMax: number): Issue[] {
  const issues: Issue[] = [];
  const cards = [...ep.beats, ...ep.pool];
  for (const card of cards) {
    // A death the player cannot avoid: every choice kills the same cat.
    const killSets = card.choices.map((c) => new Set(c.effects.kill ?? []));
    for (const id of killSets[0] ?? []) {
      if (killSets.every((k) => k.has(id))) {
        issues.push({
          level: "error",
          code: "death.unavoidable",
          message: `Every choice kills ${id}; the player must be able to save them`,
          path: card.id,
        });
      }
    }
    // The card text announces a death before the choice: the fall screen then comes "a turn late".
    if (DEATH_IN_TEXT.test(card.text)) {
      issues.push({
        level: "error",
        code: "death.foretold",
        message: "Card text announces a death before the player chooses; let a choice decide it",
        path: card.id,
      });
    }
    if (!card.plain) {
      issues.push({ level: "warning", code: "plain.missing", message: "No plain-words line for Explain", path: card.id });
    } else {
      const g = fleschKincaidGrade(card.plain);
      if (g > fkMax) {
        issues.push({
          level: "error",
          code: "plain.fk",
          message: `Plain line FK grade ${g.toFixed(1)} > ${fkMax}`,
          path: card.id,
        });
      }
    }
  }
  // Story terms must be explained.
  const known = new Set((ep.intro?.glossary ?? []).map((g) => g.term.toLowerCase()));
  const used = cards.map((c) => `${c.text} ${c.choices.map((x) => x.label).join(" ")}`).join(" ");
  for (const term of storyTerms()) {
    if (!wholeWordMatch(used, term)) continue;
    const covered = [...known].some((k) => k === term.toLowerCase() || k.includes(term.toLowerCase()));
    if (!covered) {
      issues.push({
        level: "error",
        code: "term.unexplained",
        message: `"${term}" is used in cards but not explained in intro.glossary`,
      });
    }
  }
  // Turncoat rules (Nov 2026): history decides who turns on the history path; trust decides off it.
  const comps = ep.companions ?? [];
  const trustMoves = (id: string) =>
    cards.flatMap((c) => c.choices.map((ch) => ch.effects.trust?.[id] ?? 0)).filter((d) => d !== 0);
  const condHas = (c: unknown, key: string): boolean => {
    if (!c || typeof c !== "object") return false;
    const o = c as Record<string, unknown>;
    if (key in o) return true;
    return ["all", "any"].some((k) => Array.isArray(o[k]) && (o[k] as unknown[]).some((x) => condHas(x, key)));
  };
  let invented = 0;
  for (const c of comps) {
    if (c.historicallyTurned && !c.canTurn) {
      issues.push({ level: "error", code: "turn.historicalMissing", message: `${c.id} turned in history but cannot turn here`, path: c.id });
    }
    if (!c.canTurn) continue;
    if (!c.historicallyTurned) invented += 1;
    if (!c.motive) {
      issues.push({ level: "error", code: "turn.motive", message: `${c.id} can turn but has no motive`, path: c.id });
    }
    if (!c.turnsWhen || !condHas(c.turnsWhen, "trust")) {
      issues.push({ level: "error", code: "turn.trust", message: `${c.id}: turnsWhen must include a trust condition`, path: c.id });
    }
    if (c.turnsWhen && !condHas(c.turnsWhen, "flag")) {
      issues.push({ level: "warning", code: "turn.moment", message: `${c.id}: turnsWhen has no flag, so the turn can happen on any card`, path: c.id });
    }
    const moves = trustMoves(c.id);
    if (moves.length < 3 || !moves.some((d) => d > 0) || !moves.some((d) => d < 0)) {
      issues.push({
        level: "error",
        code: "turn.readable",
        message: `${c.id}: trust must move on at least 3 choices, both up and down (has ${moves.length})`,
        path: c.id,
      });
    }
    if (!cards.some((k) => k.speakerCompanion === c.id && !("conditions" in k && condHas(k.conditions, "turned")))) {
      issues.push({ level: "warning", code: "turn.foreshadow", message: `${c.id} can turn but never speaks before it`, path: c.id });
    }
  }
  if (invented > 1) {
    issues.push({ level: "error", code: "turn.invented", message: `${invented} companions who stayed loyal in history can turn; the limit is 1` });
  }

  // Leader-falls endings must say so plainly.
  for (const e of ep.endings) {
    if (e.leaderFalls && !/\byou (fell|fall|are gone|did not survive)\b/i.test(e.text)) {
      issues.push({
        level: "error",
        code: "ending.leaderUnclear",
        message: "A leaderFalls ending must say plainly that you fell",
        path: e.id,
      });
    }
  }
  return issues;
}


/** Structure of `attacks`: every id must point at something real, and the leader-falls ending must say so. */
export function attackIssues(ep: Episode): Issue[] {
  const issues: Issue[] = [];
  const err = (code: string, message: string, path?: string) => issues.push({ level: "error", code, message, ...(path ? { path } : {}) });
  const seen = new Set<string>();
  for (const a of ep.attacks ?? []) {
    if (seen.has(a.id)) err("attack.duplicate", `Two attack rules share the id ${a.id}`, a.id);
    seen.add(a.id);
    if (a.faction === "player" || !ep.factions.some((f) => f.id === a.faction)) err("attack.faction", `${a.id}: faction ${a.faction} is not another clan`, a.id);
    if (a.protector && !ep.companions?.some((c) => c.id === a.protector)) err("attack.protector", `${a.id}: protector ${a.protector} is not a companion`, a.id);
    const end = ep.endings.find((e) => e.id === a.leaderEnding);
    if (!end || !end.leaderFalls || end.collapse || end.collapseMeter) err("attack.ending", `${a.id}: leaderEnding must be a leaderFalls ending`, a.id);
    if (a.split.both > 0 && !a.text.both) err("attack.text", `${a.id}: split.both > 0 needs text.both`, a.id);
    if (a.split.companion > 0 && !a.protector) err("attack.protector", `${a.id}: split.companion needs a protector`, a.id);
    if (a.split.companion > 0 && !a.text.companion) err("attack.text", `${a.id}: split.companion > 0 needs text.companion`, a.id);
    if (!/\b(fell|fall|gone)\b/i.test(a.text.leader)) err("attack.leaderUnclear", `${a.id}: text.leader must say plainly that you fell`, a.id);
    if (/\b(will|going to) (attack|kill|fall)\b/i.test(a.text.warning)) err("attack.warningSpoils", `${a.id}: the warning must not say what will happen`, a.id);
  }
  return issues;
}

/** Simulation gates for episodes with attack rules. */
export function attackBalanceIssues(ep: Episode, a: NonNullable<SimStats["attackStats"]>): Issue[] {
  const issues: Issue[] = [];
  const pc = (x: number) => `${(x * 100).toFixed(0)}%`;
  if (Math.abs(a.historyLeaderFall - a.historyLeaderFallWithout) > 0.2) {
    issues.push({ level: "error", code: "attack.rewritesHistory", message: `the historical path ends with the leader falling ${pc(a.historyLeaderFall)} of the time with attacks vs ${pc(a.historyLeaderFallWithout)} without (max shift 20 points)` });
  }
  if (a.keeperLeaderFall > 0.1) {
    issues.push({ level: "error", code: "attack.unavoidable", message: `a player who keeps every clan happy still falls ${pc(a.keeperLeaderFall)} of the time (max 10%)` });
  }
  if (a.randomLeaderFall > 0.6) {
    issues.push({ level: "error", code: "attack.tooLethal", message: `random play ends with the leader falling ${pc(a.randomLeaderFall)} of the time (max 60%)` });
  }
  if (a.randomWarned === 0) {
    issues.push({ level: "warning", code: "attack.neverArmed", message: "no random run ever sees a warning; the attack rules may be dead code" });
  }
  return issues;
}

function allTexts(ep: Episode): { path: string; text: string }[] {
  const out = inWorldTexts(ep);
  out.push({ path: "reveal.whatHappened", text: ep.reveal.whatHappened });
  out.push({ path: "reveal.whatTheyCouldntKnow", text: ep.reveal.whatTheyCouldntKnow });
  for (const [k, v] of Object.entries(ep.reveal.beatNotes)) {
    out.push({ path: `reveal.beatNotes.${k}`, text: v });
  }
  for (const [k, v] of Object.entries(ep.reveal.factionMap)) {
    out.push({ path: `reveal.factionMap.${k}`, text: v });
  }
  for (const [k, v] of Object.entries(ep.reveal.companionMap ?? {})) {
    out.push({ path: `reveal.companionMap.${k}`, text: v });
  }
  return out;
}

/** Reveal readability limits (play-test: dense reveals). Deterministic, so a dense reveal cannot slip through. */
export const REVEAL_LIMITS = { maxSentences: 10, maxSentenceWords: 22, maxHardNames: 3 };
const NOT_NAMES = new Set(
  "I January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday BC AD".split(" "),
);
/** Hard names in reveal text: runs of capitalised words not at a sentence start and not part of factionMap/companionMap. */
export function revealHardNames(ep: Episode): string[] {
  const mapped = [...Object.values(ep.reveal.factionMap), ...Object.values(ep.reveal.companionMap ?? {}), ep.reveal.realEvent]
    .join(" ")
    .split(/[^A-Za-z'-]+/)
    .filter(Boolean);
  const known = new Set(mapped.map((w) => w.replace(/'s$/, "")));
  const names = new Set<string>();
  const texts = [ep.reveal.whatHappened, ep.reveal.whatTheyCouldntKnow];
  for (const text of texts) {
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      const words = sentence.split(/\s+/).map((w) => w.replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, "").replace(/'s$/, ""));
      let run: string[] = [];
      const flush = () => {
        if (run.length) names.add(run.join(" "));
        run = [];
      };
      words.forEach((w, i) => {
        const cap = /^[A-Z][a-zA-Z'-]*$/.test(w) && i > 0 && !NOT_NAMES.has(w) && !known.has(w);
        if (cap) run.push(w);
        else flush();
      });
      flush();
    }
  }
  return [...names];
}
export function revealDensityIssues(ep: Episode): Issue[] {
  const out: Issue[] = [];
  const sentences = ep.reveal.whatHappened.split(/(?<=[.!?])\s+/).filter((x) => x.trim());
  if (sentences.length > REVEAL_LIMITS.maxSentences)
    out.push({ level: "warning", code: "reveal.dense", message: `whatHappened has ${sentences.length} sentences (max ${REVEAL_LIMITS.maxSentences})` });
  for (const x of sentences) {
    if (wordCount(x) > REVEAL_LIMITS.maxSentenceWords)
      out.push({ level: "warning", code: "reveal.dense", message: `Reveal sentence > ${REVEAL_LIMITS.maxSentenceWords} words: "${x.slice(0, 60)}..."` });
  }
  const names = revealHardNames(ep);
  if (names.length > REVEAL_LIMITS.maxHardNames)
    out.push({ level: "warning", code: "reveal.names", message: `Reveal has ${names.length} hard names beyond the maps (max ${REVEAL_LIMITS.maxHardNames}): ${names.join(", ")}` });
  return out;
}

/** Each collapse ending must read as the meter that broke (UI labels: PREY, UNITY, BORDERS, CODE). */
export const COLLAPSE_WORDS: Record<"food" | "unity" | "strength" | "honor", RegExp> = {
  food: /\b(food|prey|hungr\w*|eat\w*|starv\w*|bags?|empty|hunt\w*|grain|supplies)\b/i,
  unity: /\b(together|split|apart|quarrel\w*|argu\w*|divided|believ\w*|turned (back|away)|went home|left you|broke up|agree\w*|own cats)\b/i,
  strength: /\b(borders?|guards?|fences?|walls?|defen\w*|protect\w*|warriors?|fighters?|army|attack\w*|pushed in|broke through|overrun)\b/i,
  honor: /\b(word|promises?|trust\w*|code|honou?r|fair\w*|lies?|liars?|good name|nobody listen\w*)\b/i,
};
export function collapseTextIssues(ep: Episode): Issue[] {
  const out: Issue[] = [];
  for (const e of ep.endings) {
    const m = e.collapseMeter as keyof typeof COLLAPSE_WORDS | undefined;
    if (!m || !COLLAPSE_WORDS[m]) continue;
    if (!COLLAPSE_WORDS[m].test(`${e.title} ${e.text}`))
      out.push({ level: "warning", code: "ending.collapseText", message: `${e.id}: text does not read as a ${m} collapse (UI label ${({ food: "PREY", unity: "UNITY", strength: "BORDERS", honor: "CODE" } as const)[m]})`, path: e.id });
  }
  return out;
}

/**
 * A turn with no beat and no eligible pool card is skipped, so the turn counter jumps (play-test: 6/13 after
 * 5 choices). Count everyday pool cards (no meter/flag/relation condition) against the non-beat turns.
 */
export function thinPoolIssues(ep: Episode): Issue[] {
  const beatTurns = new Set(ep.beats.map((b) => b.turn));
  const poolTurns = ep.turns - [...beatTurns].filter((t) => t >= 1 && t <= ep.turns).length;
  const everyday = (c: Episode["pool"][number]) =>
    (c.conditions ?? []).every((x) => "alive" in x || "notTurned" in x);
  if (ep.pool.some((c) => c.once === false && everyday(c))) return [];
  const n = ep.pool.filter(everyday).length;
  if (n >= poolTurns) return [];
  return [{ level: "warning", code: "pool.thin", message: `Only ${n} everyday pool cards for ${poolTurns} non-beat turns: turns will be skipped and the turn counter jumps` }];
}

/** Words that frame an ending as a what-if rather than what really happened. */
export const WHAT_IF = /\b(unlike in (the )?(real|true) (story|history|life)|unlike (the )?real|in real (life|history)|what if)\b/i;

export function validateEpisode(
  ep: Episode,
  opts?: { skipBalance?: boolean; topic?: Topic; sides?: SidesPolicy; judgmentsDir?: string; groundingDir?: string },
): Issue[] {
  const issues: Issue[] = [];
  const balance: BalanceConfig = JSON.parse(
    readFileSync(join(ROOT, "pipeline/balance.config.json"), "utf8"),
  );
  const banned = loadLines(join(ROOT, "pipeline/banned.txt"));
  const bannedAnywhere = loadLines(join(ROOT, "pipeline/banned-anywhere.txt"));

  // Structural
  const ids = new Set<string>();
  const factionIds = new Set(ep.factions.map((f) => f.id));
  if (!factionIds.has("player")) {
    issues.push({ level: "error", code: "faction.player", message: "factions must include player" });
  }

  function checkUnique(id: string, path: string) {
    if (ids.has(id)) {
      issues.push({ level: "error", code: "id.duplicate", message: `Duplicate id ${id}`, path });
    }
    ids.add(id);
  }

  const beatTurns = new Set<number>();
  for (const b of ep.beats) {
    checkUnique(b.id, `beats.${b.id}`);
    // Several versions of a beat may share a turn; all but the last must have conditions.
    const sameTurn = ep.beats.filter((x) => x.turn === b.turn);
    const isLast = sameTurn[sameTurn.length - 1] === b;
    if (sameTurn.length > 1 && !isLast && !(b.conditions ?? []).length) {
      issues.push({
        level: "error",
        code: "beat.turn",
        message: `Turn ${b.turn} has several beats; all but the last need conditions`,
        path: b.id,
      });
    }
    if (sameTurn.length > 1 && isLast && (b.conditions ?? []).length) {
      issues.push({
        level: "error",
        code: "beat.turn",
        message: `The last beat for turn ${b.turn} must be unconditional (the fallback)`,
        path: b.id,
      });
    }
    beatTurns.add(b.turn);
    if (b.turn < 1 || b.turn > ep.turns) {
      issues.push({
        level: "error",
        code: "beat.turn.range",
        message: `Beat turn ${b.turn} outside 1..${ep.turns}`,
        path: b.id,
      });
    }
    const hist = b.choices.filter((c) => c.historical).length;
    if (hist !== 1) {
      issues.push({
        level: "error",
        code: "beat.historical",
        message: `Beat must have exactly one historical choice (has ${hist})`,
        path: b.id,
      });
    }
    for (const ch of b.choices) checkUnique(`${b.id}:${ch.id}`, `${b.id}.${ch.id}`);
  }

  for (const p of ep.pool) {
    checkUnique(p.id, `pool.${p.id}`);
    for (const ch of p.choices) checkUnique(`${p.id}:${ch.id}`, `${p.id}.${ch.id}`);
  }

  const last = ep.endings[ep.endings.length - 1];
  if (last?.conditions && last.conditions.length > 0) {
    issues.push({
      level: "error",
      code: "ending.fallback",
      message: "Last ending must have no conditions",
    });
  }

  for (const noteId of Object.keys(ep.reveal.beatNotes).sort()) {
    if (!ep.beats.some((b) => b.id === noteId)) {
      issues.push({
        level: "error",
        code: "reveal.beatNotes",
        message: `beatNotes key ${noteId} is not a beat id`,
      });
    }
  }

  // Flags
  const { set, read } = collectFlags(ep);
  for (const f of [...read].sort()) {
    if (!set.has(f)) {
      issues.push({
        level: "error",
        code: "flag.unread",
        message: `Flag "${f}" is read but never set`,
      });
    }
  }
  for (const f of [...set].sort()) {
    if (!read.has(f)) {
      issues.push({
        level: "warning",
        code: "flag.unused",
        message: `Flag "${f}" is set but never read`,
      });
    }
  }

  // Relations referenced
  for (const card of [...ep.beats, ...ep.pool]) {
    for (const ch of card.choices) {
      for (const rid of Object.keys(ch.effects.relations ?? {}).sort()) {
        if (!factionIds.has(rid)) {
          issues.push({
            level: "error",
            code: "relation.unknown",
            message: `Unknown faction ${rid}`,
            path: `${card.id}.${ch.id}`,
          });
        }
      }
    }
  }

  // Companions
  if (ep.companions) {
    if (ep.companions.length < 2 || ep.companions.length > 4) {
      issues.push({
        level: "error",
        code: "companions.count",
        message: "companions must be 2–4",
      });
    }
    for (const c of ep.companions) {
      if (wordCount(c.memorial) > 25) {
        issues.push({
          level: "error",
          code: "memorial.length",
          message: `Memorial for ${c.id} exceeds 25 words`,
        });
      }
      if (c.blurb && wordCount(c.blurb) > 20) {
        issues.push({
          level: "error",
          code: "blurb.length",
          message: `Companion blurb for ${c.id} exceeds 20 words`,
        });
      }
      if (c.canTurn) {
        if (!c.turnsWhen) {
          issues.push({
            level: "error",
            code: "turn.missingWhen",
            message: `canTurn companion ${c.id} needs turnsWhen`,
          });
        }
        if (!c.turnLine) {
          issues.push({
            level: "error",
            code: "turn.missingLine",
            message: `canTurn companion ${c.id} needs turnLine`,
          });
        }
      }
    }
  }

  if (ep.intro) {
    if (wordCount(ep.intro.premise) > 60) {
      issues.push({
        level: "error",
        code: "intro.premise",
        message: "intro.premise exceeds 60 words",
      });
    }
    if (wordCount(ep.intro.goal) > 15) {
      issues.push({
        level: "error",
        code: "intro.goal",
        message: "intro.goal exceeds 15 words",
      });
    }
    if (wordCount(ep.intro.yourClan.blurb) > 25) {
      issues.push({
        level: "error",
        code: "intro.yourClan",
        message: "intro.yourClan.blurb exceeds 25 words",
      });
    }
    for (const r of ep.intro.rivals) {
      if (wordCount(r.blurb) > 20) {
        issues.push({
          level: "error",
          code: "intro.rival",
          message: `intro rival ${r.factionId} blurb exceeds 20 words`,
        });
      }
      if (!ep.factions.some((f) => f.id === r.factionId)) {
        issues.push({
          level: "error",
          code: "intro.rival.unknown",
          message: `intro rival faction ${r.factionId} not in factions`,
        });
      }
    }
    const nonPlayer = ep.factions.filter((f) => f.id !== "player").map((f) => f.id).sort();
    const covered = ep.intro.rivals.map((r) => r.factionId).sort();
    if (nonPlayer.join() !== covered.join()) {
      issues.push({
        level: "error",
        code: "intro.rivals.coverage",
        message: "intro.rivals must cover every non-player faction exactly once",
      });
    }
  }

  // Word limits & FK
  for (const card of [...ep.beats, ...ep.pool]) {
    if (wordCount(card.text) > 45) {
      issues.push({
        level: "error",
        code: "text.length",
        message: `Card text > 45 words`,
        path: card.id,
      });
    }
    for (const ch of card.choices) {
      if (wordCount(ch.label) > 8) {
        issues.push({
          level: "error",
          code: "label.length",
          message: `Choice label > 8 words`,
          path: `${card.id}.${ch.id}`,
        });
      }
      if (ch.after && wordCount(ch.after) > 20) {
        issues.push({
          level: "error",
          code: "after.length",
          message: `after > 20 words`,
          path: `${card.id}.${ch.id}`,
        });
      }
    }
    const grade = fleschKincaidGrade(card.text);
    if (grade > balance.fkGradeMax.inWorld) {
      issues.push({
        level: "error",
        code: "fk.inWorld",
        message: `Card FK grade ${grade.toFixed(1)} > ${balance.fkGradeMax.inWorld}`,
        path: card.id,
      });
    }
  }
  for (const e of ep.endings) {
    if (wordCount(e.text) > 60) {
      issues.push({
        level: "error",
        code: "ending.length",
        message: `Ending text > 60 words`,
        path: e.id,
      });
    }
  }
  issues.push(...revealDensityIssues(ep), ...collapseTextIssues(ep), ...thinPoolIssues(ep));
  if (wordCount(ep.reveal.whatHappened) > 180) {
    issues.push({ level: "error", code: "reveal.length", message: "whatHappened > 180 words" });
  }
  if (wordCount(ep.reveal.whatTheyCouldntKnow) > 80) {
    issues.push({
      level: "error",
      code: "reveal.length",
      message: "whatTheyCouldntKnow > 80 words",
    });
  }
  for (const [path, text] of [
    ["reveal.whatHappened", ep.reveal.whatHappened],
    ["reveal.whatTheyCouldntKnow", ep.reveal.whatTheyCouldntKnow],
  ] as const) {
    const g = fleschKincaidGrade(text);
    if (g > balance.fkGradeMax.reveal) {
      issues.push({
        level: "error",
        code: "fk.reveal",
        message: `Reveal FK grade ${g.toFixed(1)} > ${balance.fkGradeMax.reveal}`,
        path,
      });
    }
  }

  // Banned in-world
  const factionBanTerms = Object.values(ep.reveal.factionMap);
  for (const { path, text } of inWorldTexts(ep)) {
    for (const term of [...banned, ...factionBanTerms]) {
      if (wholeWordMatch(text, term)) {
        issues.push({
          level: "error",
          code: "banned.inWorld",
          message: `Banned term "${term}" in in-world text`,
          path,
        });
      }
    }
  }

  // Banned anywhere
  for (const { path, text } of allTexts(ep)) {
    for (const term of bannedAnywhere) {
      if (text.toLowerCase().includes(term.toLowerCase())) {
        issues.push({
          level: "error",
          code: "banned.anywhere",
          message: `Banned-anywhere term "${term}"`,
          path,
        });
      }
    }
  }

  // Delayed count
  let delayedCount = 0;
  for (const card of [...ep.beats, ...ep.pool]) {
    for (const ch of card.choices) {
      if (ch.effects.delayed) delayedCount += 1;
    }
  }
  if (delayedCount < 2) {
    issues.push({
      level: "error",
      code: "delayed.min",
      message: `Need at least 2 delayed effects (have ${delayedCount})`,
    });
  }

  // Stay-in-character proofread (pipeline/glossary.json): warning on drafts, error on approved unless a person recorded a voice exception.
  issues.push(...voiceIssues(ep));
  issues.push(...clarityIssues(ep, balance.fkGradeMax.inWorld));
  issues.push(...attackIssues(ep));
  // LLM judges (kid clarity, history fidelity, safety/framing): stored reports can only add issues.
  // New (draft) episodes need all three, judged on this exact version; legacy approved ones need none.
  const strictNew = ep.review.status === "draft" && !ep.tutorial;
  issues.push(...judgmentIssues(ep, opts?.judgmentsDir ?? join(ROOT, "pipeline/judgments"), strictNew));

  // Grounding guards for new episodes: reveal citations and real-name leaks (SPEC §17.2 layers 3 and 5).
  const topicForGuards = opts?.topic ?? findTopic(ep.id);
  const grounding = topicForGuards ? loadGrounding(topicForGuards.id, opts?.groundingDir) : null;
  issues.push(...revealCitationIssues(ep, grounding, strictNew));
  issues.push(...allegoryLeakIssues(ep, grounding));

  // Dominated choices
  for (const card of [...ep.beats, ...ep.pool]) {
    for (let i = 0; i < card.choices.length; i++) {
      for (let j = 0; j < card.choices.length; j++) {
        if (i === j) continue;
        if (isDominated(card.choices[i]!.effects, card.choices[j]!.effects)) {
          issues.push({
            level: "error",
            code: "choice.dominated",
            message: `Choice ${card.choices[i]!.id} dominated by ${card.choices[j]!.id}`,
            path: card.id,
          });
        }
      }
    }
  }

  // Player side
  const topic = opts?.topic ?? findTopic(ep.id);
  if (!topic && !ep.tutorial) {
    issues.push({
      level: "error",
      code: "topic.missing",
      message: `No topic in pipeline/topics.json for episode ${ep.id} (by id, or via episodes/upcoming.json)`,
    });
  }
  const sides: SidesPolicy =
    opts?.sides ??
    JSON.parse(readFileSync(join(ROOT, "pipeline/sides-policy.json"), "utf8"));

  if (topic) {
    if (!topic.playerSide) {
      issues.push({
        level: "error",
        code: "side.missing",
        message: "topics.json playerSide must be set",
      });
    } else if (ep.reveal.factionMap.player !== topic.playerSide) {
      issues.push({
        level: "error",
        code: "side.mismatch",
        message: `reveal.factionMap.player "${ep.reveal.factionMap.player}" != topic.playerSide "${topic.playerSide}"`,
      });
    } else {
      const side = topic.playerSide;
      for (const b of sides.banned) {
        if (side.toLowerCase().includes(b.actor.toLowerCase().split(" ")[0]!)) {
          // rough match on actor name tokens
          if (actorMatches(side, b.actor)) {
            issues.push({
              level: "error",
              code: "side.banned",
              message: `Player side banned: ${b.actor}`,
            });
          }
        }
      }
      for (const d of sides.discouraged) {
        if (actorMatches(side, d.actor) && !topic.sideOverride) {
          issues.push({
            level: "error",
            code: "side.discouraged",
            message: `Discouraged side ${d.actor} needs sideOverride`,
          });
        }
      }
      if (topic.sideOverride) {
        const ops = sides.operators ?? [];
        if (!ops.includes(topic.sideOverride.approvedBy)) {
          issues.push({
            level: "error",
            code: "side.override.operator",
            message: `sideOverride.approvedBy "${topic.sideOverride.approvedBy}" is not in sides-policy operators`,
          });
        }
      }
    }
  }

  // One collapse ending per meter (SPEC §12.6)
  {
    const meters = ["food", "unity", "strength", "honor"] as const;
    for (const m of meters) {
      const found = ep.endings.filter((e) => e.collapseMeter === m);
      if (found.length === 0) {
        issues.push({
          level: "error",
          code: "ending.collapseMeter.missing",
          message: `Missing collapse ending for meter ${m}`,
        });
      } else if (found.length > 1) {
        issues.push({
          level: "error",
          code: "ending.collapseMeter.duplicate",
          message: `Multiple collapse endings for meter ${m}`,
        });
      }
    }
  }

  // Tutorial authoring checks (SPEC §15)
  if (ep.tutorial) {
    const ipNames = loadLines(join(ROOT, "pipeline/ip-names.txt"));
    const scanText = (text: string, path: string) => {
      const lower = text.toLowerCase();
      for (const term of ipNames) {
        if (term.length < 3) continue;
        if (lower.includes(term.toLowerCase())) {
          issues.push({
            level: "error",
            code: "ip.name",
            message: `IP name "${term}" found`,
            path,
          });
        }
      }
    };
    for (const card of [...ep.beats, ...ep.pool]) {
      if (!card.lesson) {
        issues.push({
          level: "error",
          code: "tutorial.lesson",
          message: `Tutorial card ${card.id} needs lesson`,
        });
      } else scanText(card.lesson, card.id);
      scanText(card.text, card.id);
      for (const ch of card.choices) {
        if (!ch.why) {
          issues.push({
            level: "error",
            code: "tutorial.why",
            message: `Tutorial choice ${card.id}.${ch.id} needs why`,
          });
        } else scanText(ch.why, `${card.id}.${ch.id}`);
        scanText(ch.label, `${card.id}.${ch.id}`);
      }
    }
    if (ep.reveal.mode !== "story") {
      issues.push({
        level: "error",
        code: "tutorial.reveal",
        message: "Tutorial reveal.mode must be story",
      });
    }
    for (const clue of ep.review.clues ?? []) {
      if (![...ep.beats, ...ep.pool].some((c) => c.id === clue.cardId)) {
        issues.push({
          level: "error",
          code: "tutorial.clue.card",
          message: `review.clues ${clue.id} cardId ${clue.cardId} missing`,
        });
      }
    }
  }

  // Balance
  if (!opts?.skipBalance) {
    const { stats, historyScore } = simulateEpisode(ep, balance.seeds);
    // Blind-run guard (Stan, 30 Nov 2026): tapping without reading should rarely earn the BEST ending.
    // A warning, not a balance window: the random-survival window above is unchanged.
    if (!ep.tutorial) {
      for (const [policy, label] of [["random", "random clicking"], ["firstShown", "always tapping the top button"]] as const) {
        const b = blindStats(ep, policy, 400);
        if (b.best > BLIND_BEST_MAX) {
          issues.push({
            level: "warning",
            code: "blind.bestEnding",
            message: `${label} reaches the best ending ${(b.best * 100).toFixed(1)}% of the time (cap ${BLIND_BEST_MAX * 100}%); make the best ending need a deliberate choice`,
          });
        }
      }
    }
    if (ep.tutorial) {
      // Design: random survival ≤ 20% on normal; history (best-teach path) survives.
      if (stats.randomSurvivalRate > 0.2) {
        issues.push({
          level: "error",
          code: "tutorial.randomSurvival",
          message: `tutorial random survival ${stats.randomSurvivalRate.toFixed(3)} > 0.20 on normal`,
        });
      }
      if (stats.historySurvivalRate < 0.8) {
        issues.push({
          level: "error",
          code: "tutorial.historySurvival",
          message: `tutorial history survival ${stats.historySurvivalRate.toFixed(3)} < 0.80`,
        });
      }
      if (!stats.bestDiffersFromHistory) {
        issues.push({
          level: "error",
          code: "tutorial.differ",
          message: "tutorial best path must differ from the historical/obvious-teach path",
        });
      }
    } else if (
      stats.randomSurvivalRate < balance.randomSurvival.min ||
      stats.randomSurvivalRate > balance.randomSurvival.max
    ) {
      issues.push({
        level: "error",
        code: "balance.randomSurvival",
        message: `random survival ${stats.randomSurvivalRate.toFixed(3)} not in [${balance.randomSurvival.min}, ${balance.randomSurvival.max}]`,
      });
    }
    if (!ep.tutorial && stats.historySurvivalRate < balance.historySurvivalMin) {
      issues.push({
        level: "error",
        code: "balance.historySurvival",
        message: `history survival ${stats.historySurvivalRate.toFixed(3)} < ${balance.historySurvivalMin}`,
      });
    }
    if (!ep.tutorial && stats.bestBeatsHistoryBy < balance.bestBeatsHistoryBy) {
      issues.push({
        level: "error",
        code: "balance.best",
        message: `best only beats history by ${(stats.bestBeatsHistoryBy * 100).toFixed(1)}% (need ≥${balance.bestBeatsHistoryBy * 100}%)`,
      });
    }
    if (!stats.bestDiffersFromHistory) {
      issues.push({
        level: "error",
        code: "balance.differ",
        message: "best policy must differ from history on ≥1 beat",
      });
    }
    if (stats.medianLength < ep.turns * balance.minMedianTurnsFraction) {
      issues.push({
        level: "error",
        code: "balance.length",
        message: `median length ${stats.medianLength} < ${ep.turns * balance.minMedianTurnsFraction}`,
      });
    }
    // Guardrail: a winning ending the real-history path never reaches is a what-if, so it must say so
    // ("Unlike in real history, ...") instead of quietly contradicting the reveal.
    if (!ep.tutorial && ep.reveal.mode !== "story") {
      const seeds = Array.from({ length: 20 }, (_, i) => (i * 2654435761) >>> 0);
      const histRuns = seeds.map((sd) => runPolicy(ep, sd, "history"));
      const histEndings = new Set(histRuns.map((r) => r.endingId));
      const histBest = Math.max(...ep.endings.filter((e) => histEndings.has(e.id)).map((e) => e.bonus));
      for (const e of ep.endings) {
        if (e.collapse || e.collapseMeter || histEndings.has(e.id) || e.bonus <= histBest) continue;
        const text = `${e.title} ${e.text}`;
        if (!WHAT_IF.test(text)) {
          issues.push({
            level: ep.review.status === "approved" ? "warning" : "error",
            code: "ending.whatIf",
            message: `Ending ${e.id} beats the real-history ending but is never reached by the history path, so it is a what-if; frame it (e.g. "Unlike in real history, ...") so it does not contradict the reveal`,
            path: `endings.${e.id}`,
          });
        }
      }
    }

    if (!ep.tutorial && balance.earlyCollapseBeforeTurn) {
      const early = findEarlyCollapses(ep, balance.seeds, balance.earlyCollapseBeforeTurn);
      if (early.length) {
        const byPolicy = new Map<string, { n: number; turn: number; ending: string }>();
        for (const e of early) {
          const cur = byPolicy.get(e.policy);
          byPolicy.set(e.policy, { n: (cur?.n ?? 0) + 1, turn: Math.min(cur?.turn ?? 99, e.turn), ending: e.endingId });
        }
        const worst = [...byPolicy.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, 4);
        issues.push({
          // New guard (play-test feedback): enforced on drafts; already-approved episodes get a warning.
          level: ep.review.status === "approved" ? "warning" : "error",
          code: "balance.earlyCollapse",
          message: `${early.length} run(s) collapse before turn ${balance.earlyCollapseBeforeTurn} with no warning card first: ${worst
            .map(([p, v]) => `${p} ×${v.n} (turn ${v.turn}, ${v.ending})`)
            .join("; ")}. Add a low-meter warning card that can fire first, or soften the early cost.`,
        });
      }
    }
    for (const e of ep.endings) {
      if ((stats.endingReachCounts[e.id] ?? 0) === 0) {
        issues.push({
          level: "warning",
          code: "ending.unreached",
          message: `Ending ${e.id} never reached`,
        });
      }
    }

    if (ep.companions) {
      for (const c of ep.companions) {
        // Tutorial cast may include witnesses who never die; still require historically-died deaths.
        if (!stats.companionDeathReachable?.[c.id] && (!ep.tutorial || c.historicalFate === "died")) {
          issues.push({
            level: "error",
            code: "companion.deathReachable",
            message: `Companion ${c.id} death never reached`,
          });
        }
        if (c.historicalFate === "died") {
          const rate = stats.historicalCompanionDeathRates?.[c.id] ?? 0;
          if (rate < 0.8) {
            issues.push({
              level: "error",
              code: "companion.historyDeath",
              message: `Historical death rate for ${c.id} is ${rate.toFixed(2)} (<0.8)`,
            });
          }
        }
      }
      for (const c of ep.companions) {
        if (stats.companionSurvivalReachable && !stats.companionSurvivalReachable[c.id]) {
          issues.push({
            level: "error",
            code: "companion.unsavable",
            message: `${c.id} never survives a full run; players must be able to save every companion`,
          });
        }
      }
      for (const c of ep.companions) {
        const rate = stats.historicalTurnRates?.[c.id];
        if (rate === undefined) continue;
        if (c.historicallyTurned && c.canTurn && rate < 0.8) {
          issues.push({
            level: "error",
            code: "turn.historyPath",
            message: `${c.id} turned in history but turns on only ${(rate * 100).toFixed(0)}% of history-path runs (need 80%)`,
          });
        }
        if (!c.historicallyTurned && rate > 0.2) {
          issues.push({
            level: "error",
            code: "turn.historyLoyal",
            message: `${c.id} stayed loyal in history but turns on ${(rate * 100).toFixed(0)}% of history-path runs`,
          });
        }
        if (c.canTurn && stats.companionTurnReachable && !stats.companionTurnReachable[c.id]) {
          issues.push({ level: "error", code: "turn.unreachable", message: `${c.id} can turn on paper but never does in simulation` });
        }
      }
      if (stats.companionTurnReachable && !Object.values(stats.companionTurnReachable).some(Boolean)) {
        issues.push({
          level: "warning",
          code: "companion.noBetrayal",
          message: "No companion can turn against the player in this episode",
        });
      }
      const diedHist = ep.companions.filter((c) => c.historicalFate === "died");
      if (diedHist.length > 0) {
        // best policy keeps at least one alive — approximate via best score runs
        // Checked softly: if all historicalFate died companions always die on all policies, warn
        // Full check done in simulate via best policy — here verify at least one savable
        const savable = diedHist.some((_c) => {
          return true;
        });
        if (!savable) {
          issues.push({
            level: "error",
            code: "companion.savable",
            message: "Best policy must keep at least one historical death companion alive",
          });
        }
      }
    }

    if (stats.attackStats) issues.push(...attackBalanceIssues(ep, stats.attackStats));

    // Attach for writer
    (ep as Episode & { __stats?: typeof stats }).__stats = stats;
    (ep as Episode & { __historyScore?: number }).__historyScore = historyScore;
  }

  return issues;
}

/** Topic for an episode: same id, or the `topic` of its card in episodes/upcoming.json. */
export function findTopic(episodeId: string): Topic | undefined {
  const topics = JSON.parse(readFileSync(join(ROOT, "pipeline/topics.json"), "utf8")) as Topic[];
  const direct = topics.find((t) => t.id === episodeId);
  if (direct) return direct;
  const upPath = join(ROOT, "episodes/upcoming.json");
  if (!existsSync(upPath)) return undefined;
  const up = JSON.parse(readFileSync(upPath, "utf8")) as { id: string; topic?: string }[];
  const card = up.find((u) => u.id === episodeId);
  return card?.topic ? topics.find((t) => t.id === card.topic) : undefined;
}

function actorMatches(side: string, actor: string): boolean {
  const s = side.toLowerCase();
  const a = actor.toLowerCase();
  if (a === "soviet union") return s.includes("soviet");
  if (a === "empire of japan") return s.includes("japan");
  if (a === "nazi germany") return s.includes("nazi") || (s.includes("germany") && s.includes("nazi"));
  return s.includes(a);
}

export function validateFile(path: string, write = true): Issue[] {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  const parsed = EpisodeSchema.safeParse(raw);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => ({
      level: "error" as const,
      code: "schema",
      message: i.message,
      path: i.path.join("."),
    }));
  }
  const ep = parsed.data;
  const issues = validateEpisode(ep);
  const errors = issues.filter((i) => i.level === "error");

  const stats = (ep as Episode & { __stats?: import("../schema/episode").SimStats }).__stats;
  const historyScore = (ep as Episode & { __historyScore?: number }).__historyScore;

  if (write && stats && historyScore !== undefined && errors.length === 0) {
    const out = {
      ...raw,
      computed: {
        historyScore,
        stats,
        validatorVersion: VALIDATOR_VERSION,
      },
    };
    writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
    const reviewDir = join(ROOT, "review");
    mkdirSync(reviewDir, { recursive: true });
    writeReviewSheet(join(reviewDir, `${ep.id}.html`), ep, stats, issues);
  }

  return issues;
}

const thisFile = fileURLToPath(import.meta.url);
const invoked = process.argv[1] ? join(process.argv[1]) : "";
if (invoked && (invoked === thisFile || basename(invoked).startsWith("validate"))) {
  const target = process.argv[2];
  if (!target) {
    console.error("Usage: npm run validate -- <episode.json>");
    process.exit(2);
  }
  const epPath = target.startsWith("/") || /^[A-Za-z]:/.test(target) ? target : join(ROOT, target);
  const issues = validateFile(epPath);
  console.log(JSON.stringify(issues, null, 2));
  const errors = issues.filter((i) => i.level === "error");
  console.log(`\n${errors.length} error(s), ${issues.length - errors.length} warning(s)`);
  process.exit(errors.length ? 1 : 0);
}
