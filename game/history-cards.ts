/** Collectible cards built only from existing reveal data and faction / companion maps. No new facts. */

export type RevealSource = {
  id: string;
  title: string;
  tutorial?: boolean;
  factions: { id: string; name: string }[];
  companions?: { id: string; name: string }[];
  reveal: {
    mode?: "history" | "story";
    realEvent: string;
    when: string;
    where: string;
    factionMap: Record<string, string>;
    companionMap?: Record<string, string>;
    whatHappened: string;
  };
};

export type HistoryCard = {
  id: string;
  episodeId: string;
  episodeTitle: string;
  kind: "event" | "faction" | "companion";
  /** Story cards are from the tutorial, not a history lesson. */
  story: boolean;
  title: string;
  kicker: string;
  body: string;
};

export function firstSentence(text: string): string {
  const trimmed = text.trim();
  const m = trimmed.match(/^[\s\S]+?[.?!](?=\s|$)/);
  return (m ? m[0] : trimmed).trim();
}

function factionName(ep: RevealSource, id: string): string {
  return ep.factions.find((f) => f.id === id)?.name ?? id;
}

function companionName(ep: RevealSource, id: string): string {
  return ep.companions?.find((c) => c.id === id)?.name ?? id;
}

export function eventCardId(episodeId: string): string {
  return `event:${episodeId}`;
}

export function factionCardId(episodeId: string, factionId: string): string {
  return `faction:${episodeId}:${factionId}`;
}

export function companionCardId(episodeId: string, companionId: string): string {
  return `companion:${episodeId}:${companionId}`;
}

export function cardsForEpisode(ep: RevealSource): HistoryCard[] {
  const story = ep.reveal.mode === "story" || Boolean(ep.tutorial);
  const cards: HistoryCard[] = [
    {
      id: eventCardId(ep.id),
      episodeId: ep.id,
      episodeTitle: ep.title,
      kind: "event",
      story,
      title: ep.reveal.realEvent,
      kicker: story ? "Story card" : "History card",
      body: [ep.reveal.when, ep.reveal.where, firstSentence(ep.reveal.whatHappened)].filter(Boolean).join(" "),
    },
  ];
  for (const [id, real] of Object.entries(ep.reveal.factionMap)) {
    cards.push({
      id: factionCardId(ep.id, id),
      episodeId: ep.id,
      episodeTitle: ep.title,
      kind: "faction",
      story,
      title: real,
      kicker: story ? `In this story: ${factionName(ep, id)}` : `In this episode: ${factionName(ep, id)}`,
      body: `${factionName(ep, id)} stands for ${real}.`,
    });
  }
  for (const [id, real] of Object.entries(ep.reveal.companionMap ?? {})) {
    cards.push({
      id: companionCardId(ep.id, id),
      episodeId: ep.id,
      episodeTitle: ep.title,
      kind: "companion",
      story,
      title: real,
      kicker: story ? `In this story: ${companionName(ep, id)}` : `In this episode: ${companionName(ep, id)}`,
      body: `${companionName(ep, id)} stands for ${real}.`,
    });
  }
  return cards;
}

export function allHistoryCards(episodes: RevealSource[]): HistoryCard[] {
  return episodes.flatMap(cardsForEpisode);
}

export function cardById(episodes: RevealSource[], id: string): HistoryCard | undefined {
  return allHistoryCards(episodes).find((c) => c.id === id);
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function historyCardBodyHtml(card: HistoryCard): string {
  return `<p class="history-kicker">${esc(card.kicker)}</p>
    <p class="history-from">${esc(card.episodeTitle)}</p>
    <p>${esc(card.body)}</p>`;
}

export function historyGalleryHtml(episodes: RevealSource[], unlockedIds: readonly string[]): string {
  const have = new Set(unlockedIds);
  const blocks = episodes
    .map((ep) => {
      const cards = cardsForEpisode(ep);
      const got = cards.filter((c) => have.has(c.id)).length;
      const tiles = cards
        .map((card) => {
          if (have.has(card.id)) {
            return `<li><button type="button" class="history-tile found" data-history-card="${esc(card.id)}"><span class="history-kicker">${esc(card.kicker)}</span><strong>${esc(card.title)}</strong></button></li>`;
          }
          return `<li><div class="history-tile locked"><div class="silhouette" aria-hidden="true"></div><div class="tile-copy"><strong>Not collected yet</strong><p>Finish this episode and look at the history page to collect this card.</p></div></div></li>`;
        })
        .join("");
      return `<div class="album-episode">
        <h3>${esc(ep.title)}</h3>
        <p class="album-count">Cards collected: ${got} of ${cards.length}</p>
        <ul class="album-grid">${tiles}</ul>
      </div>`;
    })
    .join("");
  return `<section class="records-section" id="records-history">
    <h2>History cards</h2>
    <p class="records-note">Each card uses only the names and facts already shown on the history page. Open a card to read it again.</p>
    ${blocks}
  </section>`;
}
