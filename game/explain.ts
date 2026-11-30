import type { Card, Choice, Effects, Episode, MeterKey } from "../schema/episode";
import type { GameState } from "../engine";
import { meterLabel } from "./labels";
import { consequencePreview, type HintLevel } from "./hints";

const METER_MEANING: Record<MeterKey, string> = {
  food: "how much prey the clan has to eat",
  unity: "how well your own cats stick together",
  strength: "how well your borders and fighters hold",
  honor: "whether other cats believe your word",
};

const nameOf = (ep: Episode, id: string) => ep.factions.find((f) => f.id === id)?.name ?? id;
const companionOf = (ep: Episode, id: string) => ep.companions?.find((c) => c.id === id)?.name ?? id;

/**
 * What the icons on a choice already say, in words. Says WHICH things move, never up or down,
 * so it adds no information the icons do not already show.
 */
export function iconLines(fx: Effects, ep: Episode): string[] {
  const out: string[] = [];
  for (const k of Object.keys(fx.meters ?? {}) as MeterKey[]) {
    out.push(`◆ ${meterLabel(k)}: this choice changes ${METER_MEANING[k]}.`);
  }
  for (const k of Object.keys(fx.relations ?? {}).sort()) {
    out.push(`◇ ${nameOf(ep, k)}: this choice changes how ${nameOf(ep, k)} feels about you.`);
  }
  for (const k of Object.keys(fx.trust ?? {}).sort()) {
    out.push(`♥ ${companionOf(ep, k)}: this choice changes how much ${companionOf(ep, k)} trusts you.`);
  }
  if ((fx.kill ?? []).length) out.push("✕ Danger: a cat could fall because of this choice.");
  return out;
}

function choiceBlock(ch: Choice, i: number, ep: Episode, level: HintLevel): string {
  const preview =
    level === "full"
      ? consequencePreview(ch.effects, ep)
      : "";
  const icons = level === "icons" ? iconLines(ch.effects, ep) : preview ? [preview] : [];
  const plain = ch.plain ? `<div class="ex-plain">${ch.plain}</div>` : "";
  const obvious =
    ch.obvious && level !== "off"
      ? `<li>The word OBVIOUS marks the choice that sounds best at first. It may not be.</li>`
      : "";
  const list = icons.length || obvious ? `<ul>${icons.map((l) => `<li>${l}</li>`).join("")}${obvious}</ul>` : "";
  return `<div class="ex-choice"><strong>${i + 1}. ${ch.label}</strong>${plain}${list}</div>`;
}

/** Body of the Explain panel for the card on screen. */
export function explainCard(ep: Episode, card: Card, level: HintLevel, order?: number[]): string {
  const situation = card.plain ?? card.text;
  const terms = (ep.intro?.glossary ?? []).filter((g) =>
    `${card.text} ${card.choices.map((c) => c.label).join(" ")}`.toLowerCase().includes(g.term.toLowerCase()),
  );
  const gloss = terms.length
    ? `<h3>Words in this story</h3><ul>${terms.map((g) => `<li><strong>${g.term}:</strong> ${g.meaning}</li>`).join("")}</ul>`
    : "";
  const iconsNote =
    level === "icons"
      ? `<p class="ex-note">The marks after each choice only say <em>what</em> it touches, not whether it gets better or worse. That part is up to you to guess.</p>`
      : level === "full"
        ? `<p class="ex-note">The hint under each choice says which way things tend to move. Later runs will fade these hints.</p>`
        : "";
  return `<h3>What is happening</h3><p>${situation}</p>${gloss}
    <h3>Your choices</h3>${(order ?? card.choices.map((_, i) => i)).map((ci, pos) => choiceBlock(card.choices[ci]!, pos, ep, level)).join("")}${iconsNote}`;
}

function firstSentence(t: string): string {
  return t.split(/(?<=[.!?])\s/)[0] ?? t;
}

function findCard(ep: Episode, id: string | undefined): Card | undefined {
  if (!id) return undefined;
  return ep.beats.find((b) => b.id === id) ?? ep.pool.find((p) => p.id === id);
}

function meterMarks(fx: Effects): string {
  return (Object.entries(fx.meters ?? {}) as [MeterKey, number][])
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `<span class="mm ${v > 0 ? "up" : "down"}">${meterLabel(k)} ${v > 0 ? "▲" : "▼"}</span>`)
    .join(" ");
}

export type StoryItem = { turn: number; icon: string; html: string; kind: string };

/** The recap plus everything that has happened so far, oldest first. */
export function storyItems(ep: Episode, state: GameState): StoryItem[] {
  const items: StoryItem[] = [];
  let seen = 0;
  for (const e of state.log) {
    if (e.kind === "choice") seen += 1;
    const turn = Math.max(seen, 1);
    if (e.kind === "choice") {
      const card = findCard(ep, e.cardId);
      const ch = card?.choices.find((c) => c.id === e.choiceId);
      const what = card ? firstSentence(card.plain ?? card.text) : "";
      const marks = ch ? meterMarks(ch.effects) : "";
      items.push({
        turn,
        kind: "choice",
        icon: "•",
        html: `${what} <strong>You chose: ${e.text}.</strong> ${marks}`,
      });
    } else if (e.kind === "death") {
      items.push({ turn, kind: "death", icon: "✕", html: `<strong>${e.text}</strong>` });
    } else if (e.kind === "turned") {
      items.push({ turn, kind: "turned", icon: "⚡", html: `<strong>${e.text}</strong>` });
    } else if (e.kind === "warning") {
      items.push({ turn, kind: "warning", icon: "⚠", html: `<strong>${e.text}</strong>` });
    } else if (e.kind === "attack") {
      items.push({ turn, kind: "attack", icon: "⚔", html: `<strong>${e.text}</strong>` });
    } else if (e.kind === "delayed") {
      items.push({ turn, kind: "delayed", icon: "✦", html: e.text });
    } else {
      items.push({ turn, kind: e.kind, icon: "★", html: `<strong>Ending: ${e.text}</strong>` });
    }
  }
  return items;
}

export function storySoFar(ep: Episode, state: GameState): string {
  const intro = ep.intro;
  const recap = intro
    ? `<p>${intro.premise}</p><p><strong>Your goal:</strong> ${intro.goal}</p>`
    : "<p>You lead your clan through a crisis.</p>";
  const gloss = intro?.glossary?.length
    ? `<h3>Words in this story</h3><ul>${intro.glossary.map((g) => `<li><strong>${g.term}:</strong> ${g.meaning}</li>`).join("")}</ul>`
    : "";
  const items = storyItems(ep, state);
  const timeline = items.length
    ? `<ol class="story">${items
        .map((it) => `<li class="st-${it.kind}"><span class="st-turn">Turn ${it.turn}</span><span class="st-icon">${it.icon}</span><span>${it.html}</span></li>`)
        .join("")}</ol>`
    : `<p><em>Nothing has happened yet. Your first choice starts the story.</em></p>`;
  const legend = `<p class="ex-note">✕ a cat fell · ⚡ a cat turned against you · ⚠ a clan is angry · ⚔ you were attacked · ✦ an old choice came back · ▲▼ which way a meter moved</p>`;
  return `<h3>How it started</h3>${recap}${gloss}<h3>What you have done</h3>${timeline}${legend}`;
}
