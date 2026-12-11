import { describe, expect, it } from "vitest";
import { codeAt, matchStep, newBackupCodes, newSecret, setupUri, stepAt, tidyBackupCode } from "./totp.js";

/** The key "12345678901234567890" from RFC 6238, in base32. */
const key = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("authenticator codes", () => {
  // The standard lists 8 digits; a 6-digit code is the last six of them.
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches the standard's own example at %i seconds", (seconds, code) => {
    expect(codeAt(key, stepAt(new Date(seconds * 1000)))).toBe(code);
  });

  it("allows half a minute of clock difference and no more", () => {
    const now = new Date(1_800_000_000_000);
    const step = stepAt(now);
    for (const off of [-1, 0, 1]) expect(matchStep(key, codeAt(key, step + off), now)).toBe(step + off);
    for (const off of [-2, 2]) expect(matchStep(key, codeAt(key, step + off), now)).toBeNull();
    expect(matchStep(key, "", now)).toBeNull();
  });

  it("makes a new 160-bit key each time", () => {
    expect(newSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(newSecret()).not.toBe(newSecret());
  });

  it("puts the key and the account in the QR code", () => {
    const uri = new URL(setupUri(key, "ada+1@example.com"));
    expect(decodeURIComponent(uri.pathname)).toContain("PaySplit:ada+1@example.com");
    expect(Object.fromEntries(uri.searchParams)).toEqual({
      secret: key,
      issuer: "PaySplit",
    });
  });

  it("makes eight different backup codes that survive being typed by hand", () => {
    const codes = newBackupCodes();
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) expect(code).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    expect(tidyBackupCode(` ${codes[0]?.toLowerCase().replace("-", " ")} `)).toBe(codes[0]?.replace("-", ""));
  });
});
