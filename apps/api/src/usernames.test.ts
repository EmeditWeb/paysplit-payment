import { describe, expect, it } from "vitest";
import { usernameIdeas } from "./usernames.js";

describe("username ideas", () => {
  it("builds them from the member's name", () => {
    expect(usernameIdeas("Ada", "Okafor", () => 42)).toEqual([
      "adaokafor",
      "ada_okafor",
      "aokafor",
      "okafor_ada",
      "ada42",
    ]);
  });

  it.each([
    ["José", "Núñez-Díaz"],
    ["Oluwadamilola", "Adebayo-Ogunbanjo"],
    ["", ""],
    ["李", "王"],
    ["Support", ""],
    ["Ada", ""],
  ])("always has something usable for %j %j", (first, last) => {
    const ideas = usernameIdeas(first, last);
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) expect(idea).toMatch(/^[a-z][a-z0-9_]{2,19}$/);
    expect(ideas).not.toContain("support");
  });
});
