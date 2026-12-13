import { describe, expect, it } from "vitest";
import { usernameChangeableAt, usernameIdeas } from "./usernames.js";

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

describe("when a username can be changed again", () => {
  it("is free until the first change, then 6 calendar months later, on the month's last day if needed", () => {
    expect(usernameChangeableAt(null)).toBeNull();
    expect(usernameChangeableAt(new Date("2026-12-13T10:00:00Z"))?.toISOString()).toBe(
      "2027-06-13T10:00:00.000Z",
    );
    expect(usernameChangeableAt(new Date("2026-08-31T10:00:00Z"))?.toISOString()).toBe(
      "2027-02-28T10:00:00.000Z",
    );
  });
});
