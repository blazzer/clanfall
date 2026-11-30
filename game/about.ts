/** Copy for the About / credits screen. Kept as data so tests can check the legal lines. */
export const ABOUT = {
  title: "About Clanfall",
  what: "Clanfall is a short political-crisis game. You lead a cat clan through a story based on a real historical event, then see whether you beat history. It was made for ages 8–14. Episodes deal with conflict, death and betrayal, but not gore.",
  made: "Episode text is drafted by Claude from historical sources, then checked by a validator and approved by a person. Pictures are drawn by Google Gemini and processed by artkit, then reviewed by a person before they ship. The game itself makes no network requests and does not call an AI while you play.",
  privacy: "Clanfall collects nothing. There are no accounts, no advertising, no analytics, no tracking, and no cookies from the game. While you play, the only network request is a same-origin load of this site's own art files; nothing is sent off-device. Your player name, progress, records and sound settings stay in this browser's localStorage on this device (the current session uses sessionStorage).",
  licences: [
    "Code is licensed under the MIT License, copyright Stan Ostashewski 2026.",
    "Episode text and reveals are CC BY-SA 4.0, because they derive from Wikipedia and similar sources listed on each reveal.",
    "Images are AI-generated with Google Gemini and processed by artkit. They are not photographs of real people or places.",
    "The title font is a self-hosted bitmap. Music and sound effects are generated in the browser; no third-party audio packs are used.",
  ],
};

export function aboutHtml(): string {
  const licences = ABOUT.licences.map((l) => `<li>${l}</li>`).join("");
  return `<h1>${ABOUT.title}</h1>
    <p>${ABOUT.what}</p>
    <h2>How it was made</h2>
    <p>${ABOUT.made}</p>
    <h2>Privacy</h2>
    <p>${ABOUT.privacy}</p>
    <h2>Licences and credits</h2>
    <ul>${licences}</ul>`;
}
