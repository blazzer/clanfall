import { writeFileSync } from "node:fs";
import type { Episode, SimStats } from "../schema/episode";
export type ReviewIssue = {
  level: "error" | "warning";
  code: string;
  message: string;
  path?: string;
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function writeReviewSheet(
  path: string,
  ep: Episode,
  stats: SimStats,
  issues: ReviewIssue[],
): void {
  const cards = [...ep.beats, ...ep.pool]
    .map((card) => {
      const choices = card.choices
        .map(
          (ch) =>
            `<li><strong>${esc(ch.label)}</strong>${ch.historical ? " <em>(historical)</em>" : ""}<pre>${esc(JSON.stringify(ch.effects, null, 2))}</pre>${ch.after ? `<div class="after">${esc(ch.after)}</div>` : ""}</li>`,
        )
        .join("");
      return `<section class="card"><h3>${esc(card.id)} <small>${"turn" in card ? `turn ${(card as { turn: number }).turn}` : `pool w=${(card as { weight: number }).weight}`}</small></h3><p><em>${esc(card.speaker)}</em> — ${esc(card.text)}</p><ul>${choices}</ul></section>`;
    })
    .join("\n");

  const endings = ep.endings
    .map(
      (e) =>
        `<li><strong>${esc(e.title)}</strong> (${esc(e.id)}) bonus=${e.bonus} reach=${stats.endingReachCounts[e.id] ?? 0}<br/>${esc(e.text)}</li>`,
    )
    .join("");

  const issueList = issues
    .map((i) => `<li class="${i.level}"><code>${esc(i.code)}</code> ${esc(i.message)}</li>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><title>Review — ${esc(ep.title)}</title>
<style>
body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;line-height:1.45;color:#1a1a1a}
h1,h2{margin-top:2rem} .card{border-top:1px solid #ccc;padding:1rem 0}
pre{background:#f4f4f4;padding:.5rem;overflow:auto;font-size:12px}
.error{color:#a00}.warning{color:#a60}
.stats td,.stats th{text-align:left;padding:.25rem .75rem .25rem 0}
</style></head><body>
<h1>${esc(ep.title)} <small>(${esc(ep.id)})</small></h1>
<p>Status: <strong>${esc(ep.review.status)}</strong> · Turns: ${ep.turns} · History score: ${stats.historyScore.toFixed(1)}</p>
<h2>Issues</h2>
<ul>${issueList || "<li>None</li>"}</ul>
<h2>Sim stats</h2>
<table class="stats">
<tr><th>Random survival</th><td>${(stats.randomSurvivalRate * 100).toFixed(1)}%</td></tr>
<tr><th>History survival</th><td>${(stats.historySurvivalRate * 100).toFixed(1)}%</td></tr>
<tr><th>Best score</th><td>${stats.bestScore.toFixed(1)} (beats history by ${(stats.bestBeatsHistoryBy * 100).toFixed(1)}%)</td></tr>
<tr><th>Best differs</th><td>${stats.bestDiffersFromHistory}</td></tr>
<tr><th>Median length</th><td>${stats.medianLength}</td></tr>
</table>
<h2>Cards</h2>
${cards}
<h2>Endings</h2>
<ul>${endings}</ul>
<h2>Reveal</h2>
<p><strong>${esc(ep.reveal.realEvent)}</strong> — ${esc(ep.reveal.when)}, ${esc(ep.reveal.where)}</p>
<p>${esc(ep.reveal.whatHappened)}</p>
<p><em>They couldn't know:</em> ${esc(ep.reveal.whatTheyCouldntKnow)}</p>
<h3>Sources</h3>
<ul>${ep.reveal.sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.title)}</a></li>`).join("")}</ul>
</body></html>`;

  writeFileSync(path, html);
}
