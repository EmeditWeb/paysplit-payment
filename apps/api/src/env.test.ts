import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("the payout proxy setting", () => {
  const read = (PAYOUT_PROXY: string) => loadEnv({ PAYOUT_PROXY }).PAYOUT_PROXY;

  it("takes the short form proxy sites give, or a full URL", () => {
    expect(read(" 203.0.113.7:6540:user-1:pa55 ")).toBe("http://user-1:pa55@203.0.113.7:6540");
    expect(read("https://user:pass@proxy.example:3129")).toBe("https://user:pass@proxy.example:3129");
  });

  it("never stops the API from starting, whatever is in it", () => {
    for (const wrong of ["203.0.113.7", 'http://user:pass@203.0.113.7:6540/" https://ipv4.webshare.io/']) {
      expect(read(wrong)).toBe(wrong);
    }
  });
});
