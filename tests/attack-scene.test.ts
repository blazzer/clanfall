import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AttackEvent } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { attackScene } from "../game/attack";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync("episodes/approved/caesar-4-ides.json", "utf8")));
const ev = (outcome: AttackEvent["outcome"], held = true): AttackEvent => ({
  kind: "attack",
  ruleId: "senate-attack",
  factionId: "senate",
  turn: 9,
  protectorId: "briar",
  protectorHeld: held,
  outcome,
  line: "x",
});
const by = (s: ReturnType<typeof attackScene>, key: string) => s.fighters.find((f) => f.key === key)!;

describe("attack scene", () => {
  it("lasts 5 to 6 seconds and stages charge, clash, fall, retreat in order", () => {
    const s = attackScene(ep, ev("leader", false), { protectorTurned: false });
    expect(s.duration).toBeGreaterThanOrEqual(5000);
    expect(s.duration).toBeLessThanOrEqual(6000);
    const t = s.timeline;
    expect(t.charge).toBeLessThan(t.clash);
    expect(t.clash).toBeLessThan(t.fall);
    expect(t.fall).toBeLessThan(t.retreat);
    expect(t.retreat).toBeLessThan(s.duration);
  });
  it("leader falls, attackers stay", () => {
    const s = attackScene(ep, ev("leader", false), { protectorTurned: false });
    expect(by(s, "you").falls).toBe(true);
    expect(s.fighters.filter((f) => f.side === "attacker").every((f) => !f.retreats && !f.falls)).toBe(true);
    expect(s.fighters.some((f) => f.kind === "companion" && f.side === "defender")).toBe(false);
  });
  it("a turned protector attacks from the other side", () => {
    const s = attackScene(ep, ev("leader", false), { protectorTurned: true });
    expect(s.fighters.some((f) => f.kind === "companion" && f.side === "attacker" && f.id === "briar")).toBe(true);
  });
  it("both fall: you and the protector are crossed out", () => {
    const s = attackScene(ep, ev("both"), { protectorTurned: false });
    expect(by(s, "you").falls).toBe(true);
    expect(by(s, "c-briar").falls).toBe(true);
  });
  it("only the protector falls: you stay up and the attackers retreat", () => {
    const s = attackScene(ep, ev("companion"), { protectorTurned: false });
    expect(by(s, "you").falls).toBe(false);
    expect(by(s, "c-briar").falls).toBe(true);
    expect(s.fighters.filter((f) => f.side === "attacker").every((f) => f.retreats)).toBe(true);
  });
  it("repelled: nobody on your side falls, one attacker is left behind and the rest retreat", () => {
    const s = attackScene(ep, ev("repelled"), { protectorTurned: false });
    expect(s.fighters.filter((f) => f.side === "defender").every((f) => !f.falls)).toBe(true);
    expect(s.fighters.filter((f) => f.side === "attacker" && f.falls)).toHaveLength(1);
    expect(s.fighters.filter((f) => f.side === "attacker").every((f) => f.retreats)).toBe(true);
  });
});
