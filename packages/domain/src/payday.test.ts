import { describe, expect, it } from "vitest";
import { nextPayday } from "./payday.js";

const lagosDay = (d: Date) => new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10);
const next = (payday: number, now: string) => lagosDay(nextPayday(payday, new Date(now)));

describe("next payday", () => {
  it("is this month if the day is still ahead, or today", () => {
    expect(next(28, "2026-12-10T09:00:00Z")).toBe("2026-12-28");
    expect(next(10, "2026-12-10T09:00:00Z")).toBe("2026-12-10");
  });
  it("is next month once the day has passed, across a year end", () => {
    expect(next(5, "2026-12-10T09:00:00Z")).toBe("2027-01-05");
  });
  it("clamps to the month's last day", () => {
    expect(next(31, "2027-02-03T09:00:00Z")).toBe("2027-02-28");
    expect(next(30, "2028-02-03T09:00:00Z")).toBe("2028-02-29");
    expect(next(31, "2027-04-30T12:00:00Z")).toBe("2027-04-30");
  });
  it("uses the date in Lagos, not UTC", () => {
    // 23:30 UTC on the 10th is already the 11th in Lagos.
    expect(next(10, "2026-12-10T23:30:00Z")).toBe("2027-01-10");
  });
});
