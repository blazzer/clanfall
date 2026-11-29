import { readFileSync, writeFileSync } from "node:fs";

const path = "pipeline/topics.json";
const topics = JSON.parse(readFileSync(path, "utf8")) as Array<Record<string, unknown>>;
if (topics.some((t) => t.id === "marsh-withdrawal")) {
  console.log("already present");
  process.exit(0);
}
topics.push({
  id: "marsh-withdrawal",
  event: "Cuban Missile Crisis (Soviet / Khrushchev side)",
  articles: ["Cuban Missile Crisis"],
  notes:
    "Discouraged-side trial. Mirror of island-standoff from Moscow: place boulders, face quarantine, two letters, withdraw.",
  window: { start: "1962-10-14", end: "1962-10-28" },
  playerSide: "Soviet Union (Premier Nikita Khrushchev)",
  suggestedSide: "Soviet Union (Khrushchev)",
  sideOverride: {
    reason:
      "Trial of discouraged-side policy; mirror of island-standoff for Khrushchev's climb-down",
    approvedBy: "operator-trial",
    date: "2026-11-28",
  },
});
writeFileSync(path, JSON.stringify(topics, null, 2) + "\n");
console.log("added marsh-withdrawal");
