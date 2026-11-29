import { readFileSync, writeFileSync } from "node:fs";

const path = "pipeline/topics.json";
const topics = JSON.parse(readFileSync(path, "utf8")) as Array<Record<string, unknown>>;
const t = topics.find((x) => x.id === "caesar-4-ides");
if (!t) throw new Error("caesar-4-ides missing");
t.playerSide = "Caesar";
writeFileSync(path, JSON.stringify(topics, null, 2) + "\n");
console.log("set playerSide=Caesar on caesar-4-ides");
