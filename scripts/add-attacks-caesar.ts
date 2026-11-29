/**
 * One-off content patch: faction attacks for The Moon-Stone Crown (see docs/attack-simulation.md).
 * Adds standing for Storm-Paw (so "good standing" can change), two attack rules, two attack-only endings.
 * Run: npx tsx scripts/add-attacks-caesar.ts   then   npm run validate -- episodes/approved/caesar-4-ides.json
 */
import { readFileSync, writeFileSync } from "node:fs";

const path = "episodes/approved/caesar-4-ides.json";
const ep = JSON.parse(readFileSync(path, "utf8"));

// Storm-Paw's trust moves with how you treat the deputy and the crowd's champion.
const stormTrust: Record<string, Record<string, number>> = {
  "b1-crown-mark": { "remove-watch": -5, "laugh-off": 5, "punish-crowd": -15 },
  "b2-lupercal": { "take-crown": -10, "break-crown": 5 },
  "b3-guards": { "keep-friends": 10, "walk-alone": -10 },
  "b4-reforms": { "keep-reforms": 5, "hard-line": -15, "share-power": 5 },
};
for (const beat of ep.beats) {
  const deltas = stormTrust[beat.id];
  if (!deltas) continue;
  for (const ch of beat.choices) {
    if (deltas[ch.id] === undefined) continue;
    ch.effects.trust = { ...(ch.effects.trust ?? {}), storm: deltas[ch.id] };
  }
}

// Calibrated with scripts/sim-attacks.ts (docs/attack-simulation.md). fromTurn 9 and `unless went_ides` keep the historical
// ending (the attack gate needs >=80% of historical runs to still reach the meeting and Briar's turn): a leader who walks into the meeting meets the existing meeting endings; one who stays away can still be attacked.
const common = {
  strainedAt: -15,
  grace: 2,
  fromTurn: 9,
  unless: { flag: "went_ides" },
  minTrust: 50,
  pUnprotected: 0.4,
  pProtected: 0.15,
  hostileAt: -40,
  pHostileUnprotected: 0.9,
  pHostileProtected: 0.4,
  split: { both: 0.3, companion: 0.4 },
};
ep.attacks = [
  {
    id: "crowd-attack",
    faction: "crowd",
    protector: "storm",
    ...common,
    leaderEnding: "attacked-crowd",
    text: {
      warning: "River Crowd cats are growling about you. They are not happy.",
      leader: "River Crowd cats rushed you by the river. You fell. Your clan must go on without you.",
      both: "River Crowd cats rushed you. Storm-Paw stood by you, but you both fell.",
      companion: "River Crowd cats rushed you. Storm-Paw held them back and fell. You got away.",
      repelled: "River Crowd cats rushed you. Storm-Paw stood in front of you and they backed off.",
    },
  },
  {
    id: "senate-attack",
    faction: "senate",
    protector: "briar",
    ...common,
    leaderEnding: "attacked-senate",
    text: {
      warning: "High Circle cats are cold to you. They whisper behind your back.",
      leader: "High Circle cats jumped you on the path home. You fell. Your clan must go on without you.",
      both: "High Circle cats jumped you. Briar-Friend stood by you, but you both fell.",
      companion: "High Circle cats jumped you. Briar-Friend took the blow meant for you and fell. You got away.",
      repelled: "High Circle cats jumped you. Briar-Friend shouted them down and they slunk away.",
    },
  },
];

const endings = [
  {
    id: "attacked-crowd",
    title: "The Angry River",
    bonus: -20,
    leaderFalls: true,
    text: "The River Crowd turned on you, and no friend stood by you. You fell by the river. Your clan must go on without you.",
  },
  {
    id: "attacked-senate",
    title: "The Long Walk Home",
    bonus: -20,
    leaderFalls: true,
    text: "The High Circle cats waited for you on the path. You fell. Your clan must go on without you.",
  },
];
for (const e of endings) {
  if (!ep.endings.some((x: { id: string }) => x.id === e.id)) {
    const at = ep.endings.findIndex((x: { id: string }) => x.id === "leader-falls");
    ep.endings.splice(at + 1, 0, e);
  }
}
writeFileSync(path, JSON.stringify(ep, null, 2) + "\n");
console.log("patched", path);
