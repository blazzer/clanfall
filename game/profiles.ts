import type { GameState } from "../engine";
import type { Episode } from "../schema/episode";
import { companionStatus, relationMood, showsTrust, trustMood } from "./roster";

/** What a profile popup shows. `key` is what elements carry in data-profile. */
export type Profile = {
  key: string;
  kind: "you" | "companion" | "leader" | "term" | "clan";
  name: string;
  subtitle: string;
  lines: string[];
  status: "alive" | "fallen" | "turned";
};

const ROLE_LABEL: Record<string, string> = {
  deputy: "Deputy",
  friend: "Friend",
  healer: "Healer",
  sibling: "Sibling",
  envoy: "Envoy",
};

/** keys: "you" | "companion:<id>" | "leader:<factionId>". Returns null for unknown keys. */
export function buildProfile(ep: Episode, state: GameState, key: string): Profile | null {
  if (key === "you") {
    const player = ep.factions.find((f) => f.id === "player");
    const lines = [
      ep.intro?.you ?? "You lead the clan.",
      ep.intro?.yourClan.background ?? ep.intro?.yourClan.blurb,
      ep.intro ? `Goal: ${ep.intro.goal}` : undefined,
    ].filter((x): x is string => Boolean(x));
    return { key, kind: "you", name: "You", subtitle: `Leader of ${player?.name ?? "your clan"}`, lines, status: "alive" };
  }
  const [kind, id] = key.split(":");
  if (kind === "companion") {
    const c = ep.companions?.find((x) => x.id === id);
    if (!c) return null;
    const status = companionStatus(state, c.id);
    const lines = [c.background ?? c.blurb ?? `Your ${ROLE_LABEL[c.role]?.toLowerCase() ?? c.role}.`];
    if (status === "fallen") lines.push(c.memorial);
    else if (status === "turned") lines.push("Has turned against you.");
    else if (showsTrust(ep, c.id)) lines.push(`Trust: ${trustMood(state.trust[c.id] ?? c.trust ?? 60)}.`);
    return { key, kind: "companion", name: c.name, subtitle: ROLE_LABEL[c.role] ?? c.role, lines, status };
  }
  if (kind === "leader") {
    const f = ep.factions.find((x) => x.id === id);
    if (!f?.leader) return null;
    const clan = ep.intro?.rivals.find((r) => r.factionId === f.id)?.blurb;
    const mood = relationMood(state.relations[f.id] ?? f.startRelation ?? 0);
    const lines = [f.leader.background ?? f.leader.blurb ?? `Leader of ${f.name}.`];
    if (clan) lines.push(clan);
    lines.push(`Toward you: ${mood}.`);
    return { key, kind: "leader", name: f.leader.name, subtitle: `Leader of ${f.name}`, lines, status: "alive" };
  }
  return null;
}
