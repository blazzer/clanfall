import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/draft/caesar-4-ides.json";
const ep = JSON.parse(readFileSync(path, "utf8"));

const b1 = ep.beats.find((b: { id: string }) => b.id === "b1-crown-mark");
b1.choices[0].effects = {
  meters: { honor: -15, unity: 10, strength: 10, food: -5 },
  relations: { senate: -20, crowd: -10 },
  setFlags: ["stripped_watch"],
};
b1.choices[1].effects = {
  meters: { honor: 10, unity: -10, strength: -5 },
  relations: { senate: 10, crowd: 5 },
  setFlags: ["merciful_watch"],
};

const b3 = ep.beats.find((b: { id: string }) => b.id === "b3-guards");
b3.choices[0].effects = {
  meters: { strength: 5, unity: 5, food: -10, honor: -5 },
  setFlags: ["friends_close"],
};
b3.choices[2].effects = {
  meters: { strength: 20, honor: -15, food: -20, unity: -10 },
  relations: { senate: -15 },
  setFlags: ["armed_deputy"],
  kill: ["storm"],
};

writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("repair 2");
