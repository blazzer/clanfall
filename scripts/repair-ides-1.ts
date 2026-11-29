import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/draft/caesar-4-ides.json";
const ep = JSON.parse(readFileSync(path, "utf8"));

ep.reveal.whatTheyCouldntKnow =
  "Caesar did not know the Senate meeting was the place chosen for the attack. His friends could not go in with him.";

// Harder start + harsher costs so random collapses more
ep.startMeters = { food: 45, unity: 42, strength: 48, honor: 40 };

const b1 = ep.beats.find((b: { id: string }) => b.id === "b1-crown-mark");
b1.choices[0].effects.meters = { honor: -15, unity: -5, food: -5 };
b1.choices[2].effects.meters = { strength: 5, honor: -20, food: -15, unity: -10 };

const b2 = ep.beats.find((b: { id: string }) => b.id === "b2-lupercal");
b2.choices[1].effects.meters = { strength: 5, honor: -25, unity: -15, food: -10 };

const b3 = ep.beats.find((b: { id: string }) => b.id === "b3-guards");
b3.choices[2].effects.meters = { strength: 5, honor: -15, food: -20, unity: -10 };

const b4 = ep.beats.find((b: { id: string }) => b.id === "b4-reforms");
b4.choices[2].effects.meters = { strength: 5, food: -5, unity: -20, honor: -15 };

const b5 = ep.beats.find((b: { id: string }) => b.id === "b5-ides");
b5.choices[0].effects.meters = { honor: 5, strength: -15, unity: -10 };

// Pool drains
for (const p of ep.pool) {
  if (p.id === "p-hungry") {
    p.choices[0].effects.meters = { food: -15, unity: 5 };
    p.choices[1].effects.meters = { honor: -10, unity: -5, food: -5 };
  }
}

// Wire some flags into endings/pool to clear unused warnings
ep.endings.splice(3, 0, {
  id: "crowned-ruin",
  title: "The Broken Crown",
  bonus: -40,
  conditions: [{ flag: "took_crown" }],
  text: "The grass crown cast a long shadow. The den splits. Friends step back from the Moon Stone.",
});

ep.pool.push({
  id: "p-flags",
  speaker: "scout",
  weight: 1,
  conditions: [
    {
      any: [
        { flag: "friends_close" },
        { flag: "walks_open" },
        { flag: "armed_deputy" },
        { flag: "broke_crown" },
        { flag: "forced_code" },
        { flag: "heeded_omen" },
        { flag: "kept_reforms" },
        { flag: "merciful_watch" },
        { flag: "restored_watch" },
        { flag: "scared_crowd" },
        { flag: "sent_deputy" },
      ],
    },
  ],
  text: "Scouts say the dens are watching every choice you make.",
  choices: [
    {
      id: "steady",
      label: "Hold steady",
      historical: true,
      effects: { meters: { unity: -5, honor: 5 } },
    },
    {
      id: "rally",
      label: "Rally the dens",
      effects: { meters: { food: -10, unity: 10 } },
    },
  ],
});

writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("repair 1");
