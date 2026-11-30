import { describe, expect, it } from "vitest";
import { CHOICE_ARM_MS, isChoiceArmed, keyToAction } from "../game/input";

describe("keyToAction", () => {
  it("digits choose only on play, within choice count", () => {
    expect(keyToAction({ name: "play", choiceCount: 2 }, "1")).toEqual({
      type: "choose",
      index: 0,
    });
    expect(keyToAction({ name: "play", choiceCount: 2 }, "3")).toEqual({
      type: "none",
    });
    expect(keyToAction({ name: "other" }, "1")).toEqual({ type: "none" });
    expect(keyToAction({ name: "name-entry" }, "2")).toEqual({ type: "none" });
  });

  it("Esc opens leave on play; leave-dialog maps 1/2/3", () => {
    expect(keyToAction({ name: "play", choiceCount: 3 }, "Escape")).toEqual({
      type: "leave",
    });
    expect(keyToAction({ name: "leave-dialog" }, "Escape")).toEqual({
      type: "keep",
    });
    expect(keyToAction({ name: "leave-dialog" }, "1")).toEqual({ type: "keep" });
    expect(keyToAction({ name: "leave-dialog" }, "2")).toEqual({
      type: "save-leave",
    });
    expect(keyToAction({ name: "leave-dialog" }, "3")).toEqual({
      type: "abandon",
    });
  });
});

describe("choice click arming", () => {
  it("ignores clicks for 350ms after the cards render", () => {
    const renderedAt = 1000;
    expect(isChoiceArmed(renderedAt, renderedAt)).toBe(false);
    expect(isChoiceArmed(renderedAt + CHOICE_ARM_MS - 1, renderedAt)).toBe(false);
    expect(isChoiceArmed(renderedAt + CHOICE_ARM_MS, renderedAt)).toBe(true);
  });
});
