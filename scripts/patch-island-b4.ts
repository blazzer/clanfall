import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/approved/island-standoff.json";
const ep = JSON.parse(readFileSync(path, "utf8"));
const b4 = ep.beats.find((b: { id: string }) => b.id === "b4-two-messages");
b4.choices[0].effects = {
  meters: { honor: 5, unity: 5, strength: -10 },
  relations: { rival: 15 },
  kill: ["cliff-eye"],
};
b4.choices[1].effects = {
  meters: { strength: -10, food: -10, unity: 15, honor: -5 },
  relations: { rival: -5 },
  setFlags: ["saved_cliff"],
};
if (!ep.pool.some((p: { id: string }) => p.id === "p-cliff-home")) {
  ep.pool.push({
    id: "p-cliff-home",
    speaker: "scout",
    weight: 4,
    conditions: [{ flag: "saved_cliff" }],
    once: true,
    text: "Cliff-Eye is back, shaking. The high cliffs were watched by Far-Marsh eyes.",
    choices: [
      {
        id: "rest",
        label: "Let Cliff-Eye rest",
        effects: { meters: { unity: 5, strength: -5 } },
      },
      {
        id: "send-again",
        label: "Send Cliff-Eye back up",
        historical: true,
        effects: { meters: { strength: 5, unity: -10 } },
      },
    ],
  });
}
writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("fixed b4");
