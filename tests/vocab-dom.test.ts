import { describe, expect, it } from "vitest";
import { VOCAB_SCOPE, VOCAB_SKIP } from "../game/vocab-scope";

describe("vocab linking scope", () => {
  it("does not link keywords inside choice cards", () => {
    expect(VOCAB_SCOPE).not.toMatch(/choice/);
    expect(VOCAB_SKIP).toMatch(/\.choices/);
  });
});
