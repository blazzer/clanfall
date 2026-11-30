import type { Episode } from "../../schema/episode";

/** Tiny deterministic fixture for engine unit tests. */
export const miniEpisode: Episode = {
  schemaVersion: 1,
  id: "mini-test",
  title: "Mini Test",
  turns: 8,
  factions: [
    { id: "player", name: "Home" },
    { id: "rival", name: "Away", startRelation: 0 },
  ],
  startMeters: { food: 50, unity: 50, strength: 50, honor: 50 },
  companions: [
    {
      id: "ash",
      name: "Ash-Ear",
      role: "deputy",
      historicalFate: "survived",
      memorial: "Ash-Ear kept the border watch.",
      onDeath: { meters: { unity: -20, strength: -10 } },
    },
    {
      id: "moss",
      name: "Moss-Paw",
      role: "friend",
      historicalFate: "died",
      memorial: "Moss-Paw brought news from the ridge.",
      onDeath: { meters: { unity: -15 } },
    },
  ],
  beats: [
    {
      id: "b1",
      turn: 1,
      speaker: "scout",
      text: "Rivals gather on the ridge.",
      choices: [
        {
          id: "strike",
          label: "Strike now",
          effects: {
            meters: { strength: -10, food: -5, honor: 10 },
            relations: { rival: -20 },
            setFlags: ["struck"],
            delayed: {
              inTurns: 1,
              text: "Raiders came back tired.",
              effects: { meters: { unity: -5 } },
            },
          },
        },
        {
          id: "wait",
          label: "Wait and watch",
          historical: true,
          effects: {
            meters: { honor: 5, food: 5 },
            relations: { rival: 5 },
            setFlags: ["watched"],
            delayed: {
              inTurns: 2,
              text: "The watchers grew restless.",
              effects: { meters: { unity: -5 } },
            },
          },
          after: "You hold the line.",
        },
      ],
    },
    {
      id: "b2",
      turn: 3,
      speaker: "deputy",
      speakerCompanion: "ash",
      text: "Send Moss-Paw alone, or go with him?",
      choices: [
        {
          id: "send",
          label: "Send Moss-Paw",
          historical: true,
          effects: {
            kill: ["moss"],
            meters: { honor: 5, food: 5 },
          },
        },
        {
          id: "go-together",
          label: "Go together",
          effects: {
            meters: { food: -10, strength: -5, honor: 10 },
            setFlags: ["saved_moss"],
          },
        },
      ],
    },
    {
      id: "b3",
      turn: 5,
      speaker: "elder",
      text: "The elders want a pact.",
      choices: [
        {
          id: "pact",
          label: "Make a pact",
          historical: true,
          effects: {
            relations: { rival: 30 },
            setFlags: ["pact"],
            meters: { honor: 10 },
          },
        },
        {
          id: "refuse",
          label: "Refuse",
          effects: {
            relations: { rival: -30 },
            meters: { strength: 10 },
          },
        },
      ],
    },
    {
      id: "b4",
      turn: 8,
      speaker: "envoy",
      speakerFaction: "rival",
      text: "An envoy offers last words.",
      choices: [
        {
          id: "accept",
          label: "Accept peace",
          historical: true,
          effects: { meters: { unity: 10 }, relations: { rival: 10 } },
        },
        {
          id: "war",
          label: "Prepare for war",
          effects: { meters: { strength: 10 }, relations: { rival: -40 } },
        },
      ],
    },
  ],
  pool: [
    {
      id: "p-hunger",
      speaker: "kit",
      weight: 3,
      text: "The kits are hungry.",
      choices: [
        {
          id: "feed",
          label: "Share the catch",
          historical: true,
          effects: { meters: { food: -10, unity: 10 } },
        },
        {
          id: "endure",
          label: "Tell them to wait",
          effects: { meters: { unity: -10, honor: -5 } },
        },
      ],
    },
    {
      id: "p-flag",
      speaker: "warrior",
      weight: 5,
      conditions: [{ flag: "struck" }],
      text: "Warriors want to raid again.",
      choices: [
        {
          id: "again",
          label: "Raid again",
          effects: { meters: { strength: -15 }, relations: { rival: -15 } },
        },
        {
          id: "hold",
          label: "Hold back",
          historical: true,
          effects: { meters: { unity: -5, honor: 5 } },
        },
      ],
    },
  ],
  endings: [
    {
      id: "collapse-food",
      title: "Empty Stores",
      collapseMeter: "food",
      bonus: -100,
      text: "The prey ran out and the clan scattered.",
    },
    {
      id: "collapse-unity",
      title: "Split Camp",
      collapseMeter: "unity",
      bonus: -100,
      text: "Quarrels split the camp and no one stayed.",
    },
    {
      id: "collapse-strength",
      title: "Broken Borders",
      collapseMeter: "strength",
      bonus: -100,
      text: "The borders broke and rivals walked in.",
    },
    {
      id: "collapse-honor",
      title: "Broken Word",
      collapseMeter: "honor",
      bonus: -100,
      text: "The clan's word meant nothing and trust died.",
    },
    {
      id: "peace",
      title: "Quiet Peace",
      bonus: 20,
      conditions: [{ flag: "pact" }, { relation: "rival", op: ">=", value: 20 }],
      text: "Peace holds.",
    },
    {
      id: "fallback",
      title: "Uneasy Dawn",
      bonus: 0,
      text: "The clan limps on.",
    },
  ],
  reveal: {
    realEvent: "Sample Event",
    when: "1 AD",
    where: "Nowhere",
    factionMap: { player: "Side A", rival: "Side B" },
    companionMap: { ash: "Deputy A", moss: "Scout B" },
    whatHappened:
      "Two clans met on a ridge. One struck. One watched. In the end they made a hard choice about peace.",
    whatTheyCouldntKnow: "Neither side knew how weak the other was that winter.",
    beatNotes: {
      b1: "First decision.",
      b2: "Second decision.",
      b3: "Third decision.",
      b4: "Fourth decision.",
    },
    sources: [{ title: "Example", url: "https://en.wikipedia.org/wiki/Test" }],
  },
  review: { status: "draft" },
};

/** Episode that collapses food in one choice. */
export const collapseEpisode: Episode = {
  ...miniEpisode,
  id: "collapse-test",
  turns: 8,
  startMeters: { food: 5, unity: 50, strength: 50, honor: 50 },
  beats: [
    {
      id: "b-starve",
      turn: 1,
      speaker: "elder",
      text: "Winter bites.",
      choices: [
        {
          id: "spend",
          label: "Burn the stores",
          effects: { meters: { food: -10 } },
        },
        {
          id: "save",
          label: "Ration carefully",
          historical: true,
          effects: { meters: { food: -1 } },
        },
      ],
    },
    {
      id: "b-end",
      turn: 8,
      speaker: "elder",
      text: "Spring.",
      choices: [
        { id: "ok", label: "Carry on", historical: true, effects: {} },
        { id: "party", label: "Feast", effects: { meters: { food: -1 } } },
      ],
    },
  ],
  pool: [],
};
