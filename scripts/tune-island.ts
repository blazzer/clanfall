import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/approved/island-standoff.json";
const ep = JSON.parse(readFileSync(path, "utf8"));

// Make reed-paw killable on raid path (b1)
const b1 = ep.beats.find((b: { id: string }) => b.id === "b1-scout");
const raid = b1.choices.find((c: { id: string }) => c.id === "raid");
raid.effects.kill = ["reed-paw"];
raid.after = "Your warriors slip into the dark water. Reed-Paw does not return.";
// Costly way to avoid that is simply not raiding — historical ring path keeps reed-paw

// Also allow kill on show-force as alternate death path
const b5 = ep.beats.find((b: { id: string }) => b.id === "b5-last-night");
const show = b5.choices.find((c: { id: string }) => c.id === "show-force");
show.effects.kill = ["reed-paw"];
show.effects.meters = { strength: 10, food: -15, unity: -5 };

// Nerf historical path slightly; buff non-history alternatives so best beats history ≥10%
const b2 = ep.beats.find((b: { id: string }) => b.id === "b2-envoy-offer");
const secret = b2.choices.find((c: { id: string }) => c.id === "secret-yes");
secret.effects.meters = { honor: -10, unity: 0, food: -5 };
const pub = b2.choices.find((c: { id: string }) => c.id === "public-yes");
pub.effects.meters = { honor: 15, unity: -5, food: 10 };
pub.effects.relations = { rival: 25 };

const ring = b1.choices.find((c: { id: string }) => c.id === "ring");
ring.effects.meters = { food: -15, strength: -10, honor: 5 };

const promise = b5.choices.find((c: { id: string }) => c.id === "promise");
promise.effects.meters = { honor: 5, strength: -10, food: -5 };

const elder = b5.choices.find((c: { id: string }) => c.id === "send-elder");
elder.effects.meters = { unity: 15, honor: 10, food: 5 };
elder.effects.relations = { rival: 20, island: 10 };

writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("tuned");
