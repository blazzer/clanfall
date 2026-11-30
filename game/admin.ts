/**
 * Dev-only review screens ("admin mode"). Pure HTML builders so they can be unit-tested; game/main.ts wires them
 * up behind `import.meta.env.DEV` and they are never part of a production build.
 *
 * Nothing here changes an episode. Approval stays a human act that Stan asks the assistant to run
 * (`npm run approve -- <id> --reviewer <name>` / `python tools/art/artkit.py approve <id> --reviewer <name>`).
 */
import type { Beat, Card, Choice, Condition, Effects, Episode } from "../schema/episode";

/** Raw art manifest as written by tools/art/artkit.py (only the parts the review screens read). */
export type RawManifest = {
  episodeId?: string;
  complete?: boolean;
  source?: string;
  generated?: string;
  review?: { status?: string; reviewer?: string; date?: string; notes?: string };
  assets?: {
    keyArt?: string;
    den?: string;
    endings?: Record<string, string>;
    collapse?: Record<string, string>;
    roles?: Record<string, string>;
    leaders?: Record<string, string>;
    leaderLooks?: Record<string, string>;
    portraits?: Record<string, { alive?: string; fallen?: string; turned?: string }>;
  };
  checks?: { asset: string; level: string; msg: string }[];
};

export type AdminArt = { episode: RawManifest | null; shared: RawManifest | null; base: string };

export type AdminEntry = { episode: Episode; art: AdminArt };

export type Chip = { label: string; tone: "ok" | "warn" | "bad" | "idle" };

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The name the assistant stamps on an approval. Stan is the only human reviewer. */
export const REVIEWER = "Stan Ostashewski";

export function episodeChip(ep: Episode): Chip {
  return ep.review.status === "approved"
    ? { label: `Text approved${ep.review.reviewer ? ` by ${ep.review.reviewer}` : ""}`, tone: "ok" }
    : { label: "Text: draft", tone: "warn" };
}

export function artChip(art: AdminArt): Chip {
  const m = art.episode;
  if (!m) return { label: "Art: none", tone: "idle" };
  const status = m.review?.status ?? "draft";
  const fails = (m.checks ?? []).filter((c) => c.level === "fail").length;
  if (status === "approved") return { label: `Art approved${m.review?.reviewer ? ` by ${m.review.reviewer}` : ""}`, tone: "ok" };
  if (fails) return { label: `Art: draft, ${fails} failing check${fails > 1 ? "s" : ""}`, tone: "bad" };
  if (m.complete === false) return { label: "Art: draft, images missing", tone: "bad" };
  return { label: "Art: draft", tone: "warn" };
}

/** Anything a reviewer should look at before saying yes. */
export function attentionOf(entry: AdminEntry): string[] {
  const { episode: ep, art } = entry;
  const out: string[] = [];
  if (ep.review.status !== "approved") out.push("episode text not approved");
  if (!art.episode) out.push("no art manifest");
  else {
    if (art.episode.review?.status !== "approved") out.push("art not approved");
    if (art.episode.complete === false) out.push("art images missing");
    if (art.episode.review?.notes) out.push(`art note: ${art.episode.review.notes}`);
  }
  const notes = ep.reveal.beatNotes ?? {};
  const unexplained = ep.beats.filter((b) => !notes[b.id] && !b.choices.every((c) => c.why)).length;
  if (unexplained) out.push(`${unexplained} beat${unexplained > 1 ? "s" : ""} with no decision explanation`);
  if (!ep.computed) out.push("no simulator stats");
  return out;
}

export function allCards(ep: Episode): Card[] {
  return [...ep.beats, ...ep.pool];
}

// ---------------------------------------------------------------------------------------------- formatting

export function conditionText(c: Condition): string {
  if ("meter" in c) return `${c.meter} ${c.op} ${c.value}`;
  if ("relation" in c) return `${c.relation} relation ${c.op} ${c.value}`;
  if ("trust" in c) return `trust ${c.trust} ${c.op} ${c.value}`;
  if ("flag" in c) return `flag ${c.flag}`;
  if ("notFlag" in c) return `no flag ${c.notFlag}`;
  if ("alive" in c) return `${c.alive} alive`;
  if ("dead" in c) return `${c.dead} dead`;
  if ("turned" in c) return `${c.turned} turned`;
  if ("notTurned" in c) return `${c.notTurned} not turned`;
  if ("all" in c) return `(${c.all.map(conditionText).join(" AND ")})`;
  return `(${c.any.map(conditionText).join(" OR ")})`;
}

export function conditionsText(cs?: Condition[]): string {
  return cs && cs.length ? cs.map(conditionText).join(" AND ") : "";
}

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function effectsText(e: Omit<Effects, "delayed"> | Effects): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(e.meters ?? {})) parts.push(`${k} ${sign(v)}`);
  for (const [k, v] of Object.entries(e.relations ?? {})) parts.push(`${k} relation ${sign(v)}`);
  for (const [k, v] of Object.entries(e.trust ?? {})) parts.push(`trust ${k} ${sign(v)}`);
  if (e.setFlags?.length) parts.push(`set ${e.setFlags.join(", ")}`);
  if (e.clearFlags?.length) parts.push(`clear ${e.clearFlags.join(", ")}`);
  if (e.kill?.length) parts.push(`kills ${e.kill.join(", ")}`);
  const d = (e as Effects).delayed;
  if (d) parts.push(`in ${d.inTurns} turns: "${d.text}" (${effectsText(d.effects)})`);
  return parts.length ? parts.join("; ") : "no effect";
}

export function artUrl(art: AdminArt, scope: "episode" | "shared", file: string): string {
  const id = scope === "shared" ? "shared" : (art.episode?.episodeId ?? "");
  return `${art.base}art/${id}/${file}`;
}

// ---------------------------------------------------------------------------------------------- list screen

export type AdminFilter = "all" | "todo" | "approved";

function chipHtml(c: Chip): string {
  return `<span class="adm-chip adm-${c.tone}">${esc(c.label)}</span>`;
}

function fullyApproved(e: AdminEntry): boolean {
  return e.episode.review.status === "approved" && e.art.episode?.review?.status === "approved";
}

export function adminListHtml(entries: AdminEntry[], filter: AdminFilter): string {
  const shown = entries
    .filter((e) => (filter === "all" ? true : filter === "approved" ? fullyApproved(e) : !fullyApproved(e)))
    .sort((a, b) => Number(fullyApproved(a)) - Number(fullyApproved(b)) || a.episode.id.localeCompare(b.episode.id));
  const f = (id: AdminFilter, label: string) =>
    `<button class="chip${filter === id ? " on" : ""}" data-adm-filter="${id}">${label}</button>`;
  const rows = shown
    .map((e) => {
      const att = attentionOf(e);
      const thumb = e.art.episode?.assets?.keyArt
        ? `<img class="adm-thumb" loading="lazy" src="${esc(artUrl(e.art, "episode", e.art.episode.assets.keyArt))}" alt="" />`
        : `<div class="adm-thumb adm-nothumb">no art</div>`;
      return `<button class="adm-row" data-adm-open="${esc(e.episode.id)}">
        ${thumb}
        <div class="adm-main">
          <div class="adm-title">${esc(e.episode.title)} <code>${esc(e.episode.id)}</code></div>
          <div class="adm-chips">${chipHtml(episodeChip(e.episode))}${chipHtml(artChip(e.art))}${
            e.episode.review.date ? `<span class="adm-chip adm-idle">${esc(e.episode.review.date)}</span>` : ""
          }</div>
          ${att.length ? `<div class="adm-att">${att.map(esc).join(" · ")}</div>` : `<div class="adm-att adm-clean">nothing flagged</div>`}
        </div>
      </button>`;
    })
    .join("");
  return `<section class="adm">
    <h1>Admin review <span class="adm-devtag">dev only</span></h1>
    <p class="adm-lede">Every episode, approved or not. Open one to read all its art and text without playing it, then tell the assistant to approve it or what to change.</p>
    <div class="adm-filters">${f("all", `All (${entries.length})`)}${f("todo", "Needs review")}${f("approved", "Fully approved")}</div>
    <div class="adm-list">${rows || `<p>Nothing in this filter.</p>`}</div>
  </section>`;
}

// ---------------------------------------------------------------------------------------------- episode screen

function img(art: AdminArt, scope: "episode" | "shared", file: string | undefined, label: string): string {
  if (!file) return `<figure class="adm-fig adm-missing"><div class="adm-miss">missing</div><figcaption>${esc(label)}</figcaption></figure>`;
  const u = esc(artUrl(art, scope, file));
  return `<figure class="adm-fig"><a href="${u}" target="_blank" rel="noopener"><img loading="lazy" src="${u}" alt="${esc(label)}" /></a><figcaption>${esc(label)}${
    scope === "shared" ? " <em>(shared)</em>" : ""
  }</figcaption></figure>`;
}

export function artSectionHtml(ep: Episode, art: AdminArt): string {
  const m = art.episode;
  const s = art.shared;
  if (!m) return `<h2>Art</h2><p class="adm-warn">No art manifest for this episode (it plays with the colour placeholders).</p>`;
  const a = m.assets ?? {};
  const figs: string[] = [img(art, "episode", a.keyArt, "Key art"), img(art, "episode", a.den, "Den")];
  for (const f of ep.factions) {
    const key = f.leader?.id ?? f.id;
    if (f.id === "player") continue;
    figs.push(img(art, "episode", a.leaders?.[key] ?? a.leaders?.[f.id], `Leader: ${f.leader?.name ?? f.name}`));
  }
  for (const [k, file] of Object.entries(a.leaderLooks ?? {})) figs.push(img(art, "episode", file, `Leader look: ${k}`));
  for (const c of ep.companions ?? []) {
    const p = a.portraits?.[c.id];
    figs.push(img(art, "episode", p?.alive, `${c.name}: alive`));
    figs.push(img(art, "episode", p?.fallen, `${c.name}: fallen`));
    if (c.canTurn) figs.push(img(art, "episode", p?.turned, `${c.name}: turned`));
  }
  for (const [k, file] of Object.entries(a.roles ?? {})) figs.push(img(art, "episode", file, `Role: ${k}`));
  const counted = ep.endings.filter((e) => !(e.collapse || e.collapseMeter || e.id.startsWith("collapse-")));
  for (const e of counted) figs.push(img(art, "episode", a.endings?.[e.id], `Ending: ${e.title}`));
  for (const [k, file] of Object.entries(a.collapse ?? {})) figs.push(img(art, "episode", file, `Collapse: ${k}`));
  for (const [k, file] of Object.entries(s?.assets?.collapse ?? {})) figs.push(img(art, "shared", file, `Collapse: ${k}`));
  const checks = (m.checks ?? []).filter((c) => c.level !== "ok");
  const meta = [
    `status: ${m.review?.status ?? "draft"}`,
    m.review?.reviewer ? `reviewer: ${m.review.reviewer}` : "",
    m.review?.date ? `date: ${m.review.date}` : "",
    m.source ? `source: ${m.source}` : "",
    m.generated ? `generated: ${m.generated}` : "",
    m.complete === false ? "INCOMPLETE" : "",
  ].filter(Boolean);
  return `<h2>Art</h2>
    <p class="adm-meta">${meta.map(esc).join(" · ")}</p>
    ${m.review?.notes ? `<p class="adm-warn">${esc(m.review.notes)}</p>` : ""}
    <div class="adm-figs">${figs.join("")}</div>
    ${
      checks.length
        ? `<details class="adm-checks"><summary>${checks.length} art check${checks.length > 1 ? "s" : ""} (warn/fail)</summary><ul>${checks
            .map((c) => `<li class="adm-${c.level === "fail" ? "bad" : "warn"}">${esc(c.level.toUpperCase())} ${esc(c.asset)}: ${esc(c.msg)}</li>`)
            .join("")}</ul></details>`
        : ""
    }`;
}

function para(label: string, text: string | undefined): string {
  return text ? `<p><strong>${esc(label)}:</strong> ${esc(text)}</p>` : "";
}

function flagBtn(ref: string): string {
  return `<button class="adm-flag" data-adm-flag="${esc(ref)}" title="Add this to the change notes">flag</button>`;
}

function choiceHtml(ch: Choice): string {
  const tags = [ch.historical ? "what really happened" : "", ch.obvious ? "obvious" : ""].filter(Boolean);
  return `<li class="adm-choice">
    <div><strong>${esc(ch.label)}</strong>${ch.plain ? ` <span class="adm-plain">(simple: ${esc(ch.plain)})</span>` : ""}${
      tags.length ? ` ${tags.map((t) => `<span class="adm-chip adm-idle">${esc(t)}</span>`).join("")}` : ""
    }</div>
    <div class="adm-fx">${esc(effectsText(ch.effects))}</div>
    ${ch.after ? `<div><em>Shown after:</em> ${esc(ch.after)}</div>` : ""}
    ${ch.why ? `<div class="adm-why"><em>Why:</em> ${esc(ch.why)}</div>` : ""}
  </li>`;
}

function cardHtml(card: Card, head: string, ref: string, cond?: Condition[], explanation?: unknown): string {
  const who = [card.speaker, card.speakerFaction, card.speakerLeader, card.speakerCompanion].filter(Boolean).join(" / ");
  return `<article class="adm-card" id="adm-${esc(ref)}">
    <header><strong>${esc(head)}</strong> <code>${esc(card.id)}</code> · ${esc(who)} ${flagBtn(ref)}</header>
    ${conditionsText(cond) ? `<div class="adm-fx">only when: ${esc(conditionsText(cond))}</div>` : ""}
    <p class="adm-text">${esc(card.text)}</p>
    ${card.plain ? `<p class="adm-plain"><em>Simple version:</em> ${esc(card.plain)}</p>` : ""}
    ${card.lesson ? `<p><em>Lesson:</em> ${esc(card.lesson)}</p>` : ""}
    <ul class="adm-choices">${card.choices.map(choiceHtml).join("")}</ul>
    ${explanation ? `<p class="adm-why"><strong>What it means / why these choices:</strong> ${esc(typeof explanation === "string" ? explanation : JSON.stringify(explanation))}</p>` : ""}
  </article>`;
}

export function textSectionsHtml(ep: Episode, art?: AdminArt): string {
  const i = ep.intro;
  const intro = i
    ? `<h2>Story set-up</h2>
      ${para("Tagline", i.tagline)}${para("True story from", i.trueStoryFrom)}${para("Premise", i.premise)}${para("Goal", i.goal)}
      ${para("You", i.you)}${para("Your clan", i.yourClan.blurb)}${para("Clan background", i.yourClan.background)}${para("Map", i.map)}
      ${i.rivals.map((r) => para(`Rival: ${r.factionId}`, r.blurb)).join("")}
      ${
        i.glossary?.length
          ? `<h3>Glossary</h3><ul>${i.glossary.map((g) => `<li><strong>${esc(g.term)}</strong>: ${esc(g.meaning)}</li>`).join("")}</ul>`
          : ""
      }`
    : `<h2>Story set-up</h2><p class="adm-warn">No intro block.</p>`;
  const factions = `<h2>Factions and leaders</h2><ul>${ep.factions
    .map(
      (f) =>
        `<li><strong>${esc(f.name)}</strong> <code>${esc(f.id)}</code> start relation ${f.startRelation ?? "default"}${
          f.leader
            ? `<br/>Leader <strong>${esc(f.leader.name)}</strong> ${f.leader.role ? `(${esc(f.leader.role)})` : ""}. ${esc(f.leader.blurb ?? "")} ${esc(
                f.leader.background ?? "",
              )} ${f.leader.look ? `<em>Look: ${esc(f.leader.look)}</em>` : ""}`
            : ""
        }</li>`,
    )
    .join("")}</ul>`;
  const companions = ep.companions?.length
    ? `<h2>Companions</h2>${ep.companions
        .map(
          (c) => `<article class="adm-card"><header><strong>${esc(c.name)}</strong> <code>${esc(c.id)}</code> · ${esc(c.role)} · history: ${esc(
            c.historicalFate,
          )}${c.canTurn ? " · can turn" : ""}${c.historicallyTurned ? " (historically turned)" : ""}</header>
          ${para("Blurb", c.blurb)}${para("Background", c.background)}${para("Motive", c.motive)}${para("Memorial", c.memorial)}${para("Turn line", c.turnLine)}
          ${c.turnsWhen ? `<div class="adm-fx">turns when: ${esc(conditionText(c.turnsWhen))}${c.onTurn ? `; on turn: ${esc(effectsText(c.onTurn))}` : ""}</div>` : ""}
          <div class="adm-fx">on death: ${esc(effectsText(c.onDeath))}</div></article>`,
        )
        .join("")}`
    : "";
  const beats = `<h2>Story beats (${ep.beats.length})</h2>${[...ep.beats]
    .sort((a: Beat, b: Beat) => a.turn - b.turn)
    .map((b) => cardHtml(b, `Turn ${b.turn}`, `beat:${b.id}`, b.conditions, ep.reveal.beatNotes?.[b.id]))
    .join("")}`;
  const pool = `<h2>Random event cards (${ep.pool.length})</h2>${ep.pool
    .map((p) => cardHtml(p, `Pool, weight ${p.weight}${p.once ? ", once" : ""}`, `pool:${p.id}`, p.conditions))
    .join("")}`;
  const attacks = ep.attacks?.length
    ? `<h2>Faction attacks</h2><pre class="adm-pre">${esc(JSON.stringify(ep.attacks, null, 2))}</pre>`
    : "";
  const endings = `<h2>Endings (${ep.endings.length})</h2>${ep.endings
    .map((e) => {
      const file = art?.episode?.assets?.endings?.[e.id];
      const reach = ep.computed?.stats.endingReachCounts?.[e.id];
      const kind = e.collapse || e.collapseMeter || e.id.startsWith("collapse-") ? "collapse (not counted)" : e.leaderFalls ? "leader falls" : `bonus ${e.bonus}`;
      return `<article class="adm-card" id="adm-ending:${esc(e.id)}"><header><strong>${esc(e.title)}</strong> <code>${esc(e.id)}</code> · ${esc(kind)}${
        reach !== undefined ? ` · reached in ${reach} simulated runs` : ""
      } ${flagBtn(`ending:${e.id}`)}</header>
        ${conditionsText(e.conditions) ? `<div class="adm-fx">when: ${esc(conditionsText(e.conditions))}</div>` : ""}
        <div class="adm-end">${art && file ? `<img class="adm-endimg" loading="lazy" src="${esc(artUrl(art, "episode", file))}" alt="" />` : ""}<p class="adm-text">${esc(e.text)}</p></div></article>`;
    })
    .join("")}`;
  const r = ep.reveal;
  const reveal = `<h2>History reveal</h2>
    ${para("Real event", r.realEvent)}${para("When", r.when)}${para("Where", r.where)}${para("What happened", r.whatHappened)}${para(
      "What they could not know",
      r.whatTheyCouldntKnow,
    )}
    <h3>Who was who</h3><ul>${Object.entries(r.factionMap)
      .map(([k, v]) => `<li>${esc(k)} = ${esc(v)}</li>`)
      .join("")}${Object.entries(r.companionMap ?? {})
      .map(([k, v]) => `<li>${esc(k)} = ${esc(v)}</li>`)
      .join("")}</ul>
    ${r.beatNotes && Object.keys(r.beatNotes).length ? `<p class="adm-meta">The per-beat explanations are shown on each beat card above.</p>` : ""}
    ${
      r.sources?.length
        ? `<h3>Sources</h3><ul>${r.sources.map((s) => `<li>${esc(typeof s === "string" ? s : JSON.stringify(s))}</li>`).join("")}</ul>`
        : ""
    }`;
  const clues = ep.review.clues?.length
    ? `<h3>Clues</h3><ul>${ep.review.clues.map((c) => `<li><code>${esc(c.cardId)}</code> ${esc(c.text)}</li>`).join("")}</ul>`
    : "";
  const st = ep.computed?.stats;
  const stats = st
    ? `<h2>Simulator stats</h2><p class="adm-meta">validator ${esc(ep.computed?.validatorVersion)} · random survival ${pct(st.randomSurvivalRate)} · history survival ${pct(
        st.historySurvivalRate,
      )} · history score ${st.historyScore} · best score ${st.bestScore} · median length ${st.medianLength} turns</p>`
    : `<h2>Simulator stats</h2><p class="adm-warn">None recorded.</p>`;
  return [intro, factions, companions, beats, pool, attacks, endings, reveal, clues, stats].join("\n");
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The "tell the assistant" panel: copy-ready lines; the assistant (not this page) runs the approve scripts. */
export function decisionPanelHtml(ep: Episode, art: AdminArt, notes: string): string {
  const hasArt = Boolean(art.episode);
  return `<aside class="adm-decide">
    <h2>Your decision</h2>
    <p>This page only reads. To approve or request changes, copy a line below and paste it to the assistant, who runs the scripts under your name.</p>
    <div class="adm-chips">${chipHtml(episodeChip(ep))}${chipHtml(artChip(art))}</div>
    <textarea class="adm-notes" data-adm-notes="1" rows="5" placeholder="What should change? Use the flag buttons on a card or ending to add it here.">${esc(notes)}</textarea>
    <div class="adm-actions">
      <button data-adm-copy="approve">Copy "approve"${hasArt ? " (text + art)" : ""}</button>
      <button class="secondary" data-adm-copy="changes">Copy "change this"</button>
    </div>
    <p class="adm-copied" aria-live="polite"></p>
  </aside>`;
}

export function approveMessage(ep: Episode, art: AdminArt): string {
  const parts = [`Approve "${ep.title}" (${ep.id}) as ${REVIEWER}: I reviewed the text${art.episode ? " and the art" : ""} and it is good.`];
  parts.push(`Run: npm run approve -- ${ep.id} --reviewer "${REVIEWER}"${ep.review.status === "approved" ? " --restamp" : ""}`);
  if (art.episode) parts.push(`and: python tools/art/artkit.py approve ${ep.id} --reviewer "${REVIEWER}"`);
  return parts.join("\n");
}

export function changesMessage(ep: Episode, notes: string): string {
  return `Changes needed for "${ep.title}" (${ep.id}), do not approve yet:\n${notes.trim() || "(write what to change)"}`;
}

export function adminEpisodeHtml(entry: AdminEntry, notes: string): string {
  const { episode: ep, art } = entry;
  const att = attentionOf(entry);
  return `<section class="adm adm-episode">
    <p><button class="secondary small" data-adm-back="1">&larr; All episodes</button></p>
    <h1>${esc(ep.title)} <code>${esc(ep.id)}</code></h1>
    <div class="adm-chips">${chipHtml(episodeChip(ep))}${chipHtml(artChip(art))}${
      ep.review.date ? `<span class="adm-chip adm-idle">${esc(ep.review.date)}</span>` : ""
    }</div>
    ${ep.review.notes ? `<p class="adm-meta">Review note: ${esc(ep.review.notes)}</p>` : ""}
    ${att.length ? `<ul class="adm-attlist">${att.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
    ${decisionPanelHtml(ep, art, notes)}
    ${artSectionHtml(ep, art)}
    ${textSectionsHtml(ep, art)}
    <p><button class="secondary small" data-adm-back="1">&larr; All episodes</button></p>
  </section>`;
}
