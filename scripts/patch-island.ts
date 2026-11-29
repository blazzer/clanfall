import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/approved/island-standoff.json";
const ep = JSON.parse(readFileSync(path, "utf8"));

ep.companions = [
  {
    id: "reed-paw",
    name: "Reed-Paw",
    role: "deputy",
    historicalFate: "survived",
    memorial: "Reed-Paw kept calm counsel when the clan wanted to fight.",
    onDeath: { meters: { unity: -20, honor: -5 } },
  },
  {
    id: "cliff-eye",
    name: "Cliff-Eye",
    role: "friend",
    historicalFate: "died",
    memorial: "Cliff-Eye watched the high cliffs and brought hard news home.",
    onDeath: { meters: { unity: -15, strength: -10 } },
  },
];

ep.reveal.companionMap = {
  "reed-paw": "Robert F. Kennedy",
  "cliff-eye": "Major Rudolf Anderson",
};

for (const b of ep.beats) {
  if (b.speaker === "deputy") b.speakerCompanion = "reed-paw";
}

const b4 = ep.beats.find((b: { id: string }) => b.id === "b4-two-messages");
b4.text =
  "Two notes from Far-Marsh. One is soft. One is hard. Cliff-Eye is still out on the cliffs. What do we do?";
b4.choices = [
  {
    id: "answer-gentle",
    label: "Answer the soft note",
    historical: true,
    effects: {
      meters: { honor: 5, unity: 5 },
      relations: { rival: 15 },
      kill: ["cliff-eye"],
    },
    after: "You answer the soft note. Cliff-Eye does not come home.",
  },
  {
    id: "call-home",
    label: "Call Cliff-Eye home first",
    effects: {
      meters: { strength: -15, food: -10, honor: -5 },
      relations: { rival: -5 },
      setFlags: ["saved_cliff"],
    },
    after: "Cliff-Eye returns. The notes wait unanswered a while.",
  },
  {
    id: "answer-angry",
    label: "Answer the hard note",
    effects: {
      meters: { strength: 10, unity: -10, food: -5 },
      relations: { rival: -15 },
    },
    after: "The fight of words gets sharper.",
  },
];

const hunger = ep.pool.find((p: { id: string }) => p.id === "p-hunger");
if (hunger) {
  hunger.conditions = [
    {
      any: [
        { meter: "food", op: "<", value: 50 },
        { flag: "patrol_ring" },
        { flag: "waited" },
      ],
    },
  ];
}

ep.reveal.whatHappened =
  "In October 1962, U.S. planes found Soviet missiles in Cuba. Advisers wanted a strike or invasion. President Kennedy chose a naval quarantine instead. For thirteen days the world waited. Soviet leader Khrushchev sent two letters: a soft one and a hard one. Kennedy answered the soft letter in public. In secret, his brother told the Soviets that U.S. missiles in Turkey would also leave. The Soviets took their missiles out. The U.S. later took its missiles out of Turkey.";

ep.reveal.whatTheyCouldntKnow =
  "Kennedy did not know Soviet forces in Cuba already had short-range nuclear weapons ready. A strike or invasion might have started a nuclear war. Historians learned this only decades later.";

ep.review.notes =
  "Companions added (Reed-Paw / RFK; Cliff-Eye / Anderson). Balance tuned in M2.";

writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("patched island-standoff");
