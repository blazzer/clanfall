import type { Episode } from "../schema/episode";
import type { AttackEvent } from "../engine";

/** One cat in the attack scene. `side` says where it starts; `falls` and `retreats` say how it ends. */
export type Fighter = {
  key: string;
  side: "defender" | "attacker";
  kind: "you" | "companion" | "leader" | "mob";
  id: string;
  name: string;
  falls: boolean;
  retreats: boolean;
};

export type AttackScene = {
  title: string;
  line: string;
  outcome: AttackEvent["outcome"];
  fighters: Fighter[];
  /** Total length of the animation in ms. */
  duration: number;
  /** When the clash lands, when the fallen are crossed out, when the retreat starts (ms from start). */
  timeline: { charge: number; clash: number; fall: number; retreat: number };
};

/**
 * Who stands where, and how it ends. Pure, so it can be tested.
 * Defenders: you, and the protector if they held. Attackers: the clan's leader plus two of their cats.
 * A protector who has turned does not defend: they come at you from the other side.
 */
export function attackScene(ep: Episode, event: AttackEvent, opts: { protectorTurned: boolean }): AttackScene {
  const faction = ep.factions.find((f) => f.id === event.factionId);
  const protector = event.protectorId ? ep.companions?.find((c) => c.id === event.protectorId) : undefined;
  const youFall = event.outcome === "leader" || event.outcome === "both";
  const protectorFalls = event.outcome === "both" || event.outcome === "companion";
  const attackersWin = youFall;
  const fighters: Fighter[] = [
    { key: "you", side: "defender", kind: "you", id: "you", name: "You", falls: youFall, retreats: false },
  ];
  if (protector && event.protectorHeld) {
    fighters.push({ key: `c-${protector.id}`, side: "defender", kind: "companion", id: protector.id, name: protector.name, falls: protectorFalls, retreats: false });
  }
  const clanName = faction?.name ?? "The clan";
  const leaderName = faction?.leader?.name ?? clanName;
  fighters.push({ key: "a-leader", side: "attacker", kind: "leader", id: event.factionId, name: leaderName, falls: false, retreats: !attackersWin });
  if (protector && opts.protectorTurned && !event.protectorHeld) {
    fighters.push({ key: `t-${protector.id}`, side: "attacker", kind: "companion", id: protector.id, name: protector.name, falls: false, retreats: !attackersWin });
  }
  fighters.push({ key: "a-mob1", side: "attacker", kind: "mob", id: event.factionId, name: `${clanName} cat`, falls: event.outcome === "repelled", retreats: !attackersWin });
  fighters.push({ key: "a-mob2", side: "attacker", kind: "mob", id: event.factionId, name: `${clanName} cat`, falls: false, retreats: !attackersWin });
  return {
    title: "You are under attack!",
    line: event.line,
    outcome: event.outcome,
    fighters,
    duration: 5600,
    timeline: { charge: 700, clash: 2300, fall: 3100, retreat: 4100 },
  };
}
