import { describe, expect, it } from "vitest";
import { endingRecoveryHtml } from "../game/ending-actions";

describe("ending recovery buttons", () => {
  it("hides mid-game rewinds on Normal and offers Try this on Easy", () => {
    const html = endingRecoveryHtml({
      difficulty: "normal",
      collapsed: true,
      lost: true,
      dropTurn: 3,
      lastTurn: 5,
    });
    expect(html).not.toMatch(/Go back to before the big drop/);
    expect(html).not.toMatch(/Retry turn/);
    expect(html).toMatch(/Try again with hints/);
    expect(html).toMatch(/Try this on Easy/);
  });

  it("keeps rewind buttons on Easy and does not offer Try this on Easy", () => {
    const html = endingRecoveryHtml({
      difficulty: "easy",
      collapsed: true,
      lost: true,
      dropTurn: 3,
      lastTurn: 5,
    });
    expect(html).toMatch(/Go back to before the big drop \(turn 3\)/);
    expect(html).toMatch(/Retry turn 5/);
    expect(html).toMatch(/Try again with hints/);
    expect(html).not.toMatch(/Try this on Easy/);
  });
});
