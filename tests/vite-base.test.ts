import { describe, expect, it } from "vitest";
import { normalizeViteBase } from "../vite-base";

describe("normalizeViteBase", () => {
  it("defaults to a relative base", () => {
    expect(normalizeViteBase(undefined)).toBe("./");
    expect(normalizeViteBase("")).toBe("./");
    expect(normalizeViteBase("  ")).toBe("./");
    expect(normalizeViteBase("./")).toBe("./");
  });

  it("adds a trailing slash to an absolute prefix", () => {
    expect(normalizeViteBase("/clanfall")).toBe("/clanfall/");
    expect(normalizeViteBase("/clanfall/")).toBe("/clanfall/");
  });
});
