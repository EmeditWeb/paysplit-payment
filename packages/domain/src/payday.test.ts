import { describe, expect, it } from "vitest";
import { isPayday, lagosMonthStart, nextPayday } from "./payday.js";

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

describe("isPayday", () => {
  it("is true on the day in Lagos, from midnight Lagos time", () => {
    expect(isPayday(15, new Date("2026-06-14T23:00:00Z"))).toBe(true); // 00:00 on the 15th in Lagos
    expect(isPayday(15, new Date("2026-06-14T22:59:00Z"))).toBe(false);
    expect(isPayday(15, new Date("2026-06-16T05:00:00Z"))).toBe(false);
  });

  it("treats a day past the month's end as its last day", () => {
    expect(isPayday(31, new Date("2027-02-28T05:00:00Z"))).toBe(true);
    expect(isPayday(30, new Date("2026-04-30T05:00:00Z"))).toBe(true);
    expect(isPayday(31, new Date("2026-03-30T05:00:00Z"))).toBe(false);
  });
});

describe("lagosMonthStart", () => {
  it("is midnight on the 1st in Lagos", () => {
    expect(lagosMonthStart(new Date("2026-06-15T05:00:00Z")).toISOString()).toBe("2026-05-31T23:00:00.000Z");
    expect(lagosMonthStart(new Date("2026-06-30T23:30:00Z")).toISOString()).toBe("2026-06-30T23:00:00.000Z");
  });
});
