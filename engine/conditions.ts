import type { Condition, Meters } from "../schema/episode";

export interface ConditionContext {
  meters: Meters;
  relations: Record<string, number>;
  trust: Record<string, number>;
  flags: readonly string[];
  deadCompanions: readonly string[];
  turnedCompanions: readonly string[];
}

export function evalCondition(c: Condition, ctx: ConditionContext): boolean {
  const { meters, relations, trust, flags, deadCompanions, turnedCompanions } = ctx;
  if ("meter" in c) {
    return compare(meters[c.meter], c.op, c.value);
  }
  if ("relation" in c) {
    const rel = relations[c.relation] ?? 0;
    return compare(rel, c.op, c.value);
  }
  if ("trust" in c) {
    const t = trust[c.trust] ?? 60;
    return compare(t, c.op, c.value);
  }
  if ("flag" in c) {
    return flags.includes(c.flag);
  }
  if ("notFlag" in c) {
    return !flags.includes(c.notFlag);
  }
  if ("alive" in c) {
    return !deadCompanions.includes(c.alive);
  }
  if ("dead" in c) {
    return deadCompanions.includes(c.dead);
  }
  if ("turned" in c) {
    return turnedCompanions.includes(c.turned);
  }
  if ("notTurned" in c) {
    return !turnedCompanions.includes(c.notTurned);
  }
  if ("all" in c) {
    return c.all.every((x) => evalCondition(x, ctx));
  }
  if ("any" in c) {
    return c.any.some((x) => evalCondition(x, ctx));
  }
  return false;
}

export function conditionContext(state: {
  meters: Meters;
  relations: Record<string, number>;
  trust: Record<string, number>;
  flags: readonly string[];
  deadCompanions: readonly string[];
  turnedCompanions: readonly string[];
}): ConditionContext {
  return {
    meters: state.meters,
    relations: state.relations,
    trust: state.trust,
    flags: state.flags,
    deadCompanions: state.deadCompanions,
    turnedCompanions: state.turnedCompanions,
  };
}

function compare(left: number, op: "<" | "<=" | ">" | ">=", right: number): boolean {
  switch (op) {
    case "<":
      return left < right;
    case "<=":
      return left <= right;
    case ">":
      return left > right;
    case ">=":
      return left >= right;
  }
}
