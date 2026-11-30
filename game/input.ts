export type InputScreen =
  | { name: "play"; choiceCount: number }
  | { name: "leave-dialog" }
  | { name: "name-entry" }
  | { name: "other" };

export type InputAction =
  | { type: "choose"; index: number }
  | { type: "leave" }
  | { type: "keep" }
  | { type: "save-leave" }
  | { type: "abandon" }
  | { type: "none" };

/** Pure key → action map. Digits only choose on the play screen. */
export function keyToAction(screen: InputScreen, key: string): InputAction {
  if (screen.name === "leave-dialog") {
    if (key === "Escape" || key === "1") return { type: "keep" };
    if (key === "2") return { type: "save-leave" };
    if (key === "3") return { type: "abandon" };
    return { type: "none" };
  }

  if (screen.name === "play") {
    if (key === "Escape") return { type: "leave" };
    if (key >= "1" && key <= "9") {
      const index = Number(key) - 1;
      if (index < screen.choiceCount) return { type: "choose", index };
    }
    return { type: "none" };
  }

  return { type: "none" };
}

/** Ignore clicks on a freshly rendered choice row so a double-click on Begin cannot pick a choice. */
export const CHOICE_ARM_MS = 350;

export function isChoiceArmed(now: number, renderedAt: number, delay = CHOICE_ARM_MS): boolean {
  return now >= renderedAt + delay;
}
