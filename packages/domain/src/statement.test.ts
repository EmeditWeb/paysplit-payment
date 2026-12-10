import { describe, expect, it } from "vitest";
import { statementDays } from "./statement.js";

describe("statement periods", () => {
  it("counts whole calendar months up to today", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(statementDays("This month", now)).toEqual({ from: "2026-12-01", to: "2026-12-10" });
    expect(statementDays("Last month", now)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(statementDays("Last 3 months", now)).toEqual({ from: "2026-10-01", to: "2026-12-10" });
    expect(statementDays("Last 12 months", now)).toEqual({ from: "2026-01-01", to: "2026-12-10" });
  });

  it("goes back over a new year, and knows a leap day", () => {
    expect(statementDays("Last month", new Date("2027-01-31T12:00:00Z"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(statementDays("Last month", new Date("2028-03-31T12:00:00Z")).to).toBe("2028-02-29");
  });

  it("uses the day it is in Nigeria, not in London", () => {
    expect(statementDays("This month", new Date("2026-12-31T23:30:00Z"))).toEqual({
      from: "2027-01-01",
      to: "2027-01-01",
    });
  });
});
