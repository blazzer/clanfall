import type { AttackScene, Fighter } from "./attack";
import { playSfx } from "./sfx";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function portrait(f: Fighter, i: number): string {
  if (f.kind === "you") return `<div class="roster-portrait large" data-you="1"></div>`;
  if (f.kind === "companion") return `<div class="roster-portrait large" data-pelt="${esc(f.id)}"></div>`;
  // Attackers: the clan leader's face; the two other cats wear the same art in a different tint.
  return `<div class="roster-portrait large attacker-face ${f.kind}" data-leaderface="${esc(f.id)}" style="--tint:${i * 70}deg"></div>`;
}

/** The markup for the attack screen. Call paintPortraits() on it afterwards. */
export function attackHtml(scene: AttackScene): string {
  const side = (s: Fighter["side"]) =>
    scene.fighters
      .filter((f) => f.side === s)
      .map(
        (f, i) =>
          `<div class="fighter ${f.side} ${f.kind}${f.retreats ? " retreats" : ""}" data-falls="${f.falls ? 1 : 0}">
            ${portrait(f, i)}<div class="fname">${esc(f.name)}</div><div class="cross" aria-hidden="true">✕</div>
          </div>`,
      )
      .join("");
  return `<h1 class="attack-title">${esc(scene.title)}</h1>
    <div class="arena" data-outcome="${scene.outcome}">
      <div class="side left">${side("defender")}</div>
      <div class="burst" aria-hidden="true">✸</div>
      <div class="side right">${side("attacker")}</div>
    </div>
    <p class="attack-line" hidden>${esc(scene.line)}</p>
    <div class="actions">
      <button data-continue="1" hidden>Continue</button>
      <button class="secondary small" data-skip="1">Skip</button>
    </div>`;
}

/**
 * Runs the 5-6 second animation: alarm, charge, clash, the fallen are crossed out, the beaten side retreats and leaves the fallen behind.
 * Returns a function that stops it. `onDone` runs when the result is shown (or at once for reduced motion or Skip).
 */
export function runAttack(root: HTMLElement, scene: AttackScene, onDone: () => void): () => void {
  const arena = root.querySelector<HTMLElement>(".arena")!;
  const line = root.querySelector<HTMLElement>(".attack-line")!;
  const cont = root.querySelector<HTMLButtonElement>("[data-continue]")!;
  const skip = root.querySelector<HTMLButtonElement>("[data-skip]")!;
  arena.style.setProperty("--dx", `${Math.round(arena.clientWidth * 0.15)}px`);
  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const fallen = () => [...arena.querySelectorAll<HTMLElement>('.fighter[data-falls="1"]')];
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach((t) => window.clearTimeout(t));
    arena.classList.add("alert", "charging", "resolved", "retreating");
    fallen().forEach((el) => el.classList.add("fell"));
    line.hidden = false;
    cont.hidden = false;
    skip.hidden = true;
    cont.focus();
    onDone();
  };
  skip.onclick = finish;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return () => undefined;
  }
  const t = scene.timeline;
  at(0, () => {
    arena.classList.add("alert");
    playSfx("alarm");
  });
  at(t.charge, () => {
    arena.classList.add("charging");
    playSfx("charge");
  });
  at(t.clash, () => {
    arena.classList.add("clash");
    playSfx("clash");
  });
  at(t.fall, () => {
    arena.classList.add("resolved");
    fallen().forEach((el, i) => timers.push(window.setTimeout(() => {
      el.classList.add("fell");
      playSfx("fall");
    }, i * 280)));
  });
  at(t.retreat, () => {
    arena.classList.add("retreating");
    if (scene.fighters.some((f) => f.retreats)) playSfx("retreat");
  });
  at(scene.duration, finish);
  return () => {
    done = true;
    timers.forEach((x) => window.clearTimeout(x));
  };
}
