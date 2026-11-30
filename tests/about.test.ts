import { describe, expect, it } from "vitest";
import { ABOUT, aboutHtml } from "../game/about";

describe("about screen", () => {
  it("states how it was made, privacy, and licences", () => {
    const html = aboutHtml();
    expect(html).toContain("Claude");
    expect(html).toContain("Gemini");
    expect(html).toContain("collects nothing");
    expect(html).toContain("no advertising");
    expect(html).toContain("no analytics");
    expect(html).toContain("localStorage");
    expect(html).toContain("MIT License");
    expect(html).toContain("CC BY-SA 4.0");
    expect(ABOUT.licences.length).toBeGreaterThanOrEqual(3);
  });
});
