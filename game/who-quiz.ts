import type { Episode } from "../schema/episode";

export type QuizItem = { key: string; kind: "faction" | "companion"; name: string; answer: string };
export type Quiz = { items: QuizItem[]; options: string[] };

/** Small deterministic shuffle (mulberry32) so the same run always shows the same order. */
function shuffle<T>(arr: T[], seed: number): T[] {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * "Who was who?" quiz built from the episode's reveal maps. Null when there is nothing worth matching
 * (tutorial, fewer than 2 items, or two items that share an answer).
 */
export function buildQuiz(ep: Episode, seed: number): Quiz | null {
  if (ep.tutorial) return null;
  const items: QuizItem[] = [];
  for (const [id, answer] of Object.entries(ep.reveal.factionMap)) {
    const f = ep.factions.find((x) => x.id === id);
    if (f) items.push({ key: `f:${id}`, kind: "faction", name: f.name, answer });
  }
  for (const [id, answer] of Object.entries(ep.reveal.companionMap ?? {})) {
    const c = ep.companions?.find((x) => x.id === id);
    if (c) items.push({ key: `c:${id}`, kind: "companion", name: c.name, answer });
  }
  const answers = items.map((i) => i.answer);
  if (items.length < 2 || new Set(answers).size !== answers.length) return null;
  return { items, options: shuffle(answers, seed) };
}

export type QuizResult = { correct: string[]; wrong: string[]; score: number; total: number };

/** `picks` maps item key to the chosen answer. An item with no pick counts as wrong. */
export function gradeQuiz(quiz: Quiz, picks: Record<string, string>): QuizResult {
  const correct: string[] = [];
  const wrong: string[] = [];
  for (const it of quiz.items) (picks[it.key] === it.answer ? correct : wrong).push(it.key);
  return { correct, wrong, score: correct.length, total: quiz.items.length };
}
