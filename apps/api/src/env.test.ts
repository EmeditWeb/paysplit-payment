import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("the payout proxy setting", () => {
  const read = (PAYOUT_PROXY: string) => loadEnv({ PAYOUT_PROXY }).PAYOUT_PROXY;

  it("takes the short form proxy sites give, or a full URL", () => {
    expect(read(" 203.0.113.7:6540:user-1:pa55 ")).toBe("http://user-1:pa55@203.0.113.7:6540");
    expect(read("https://user:pass@proxy.example:3129")).toBe("https://user:pass@proxy.example:3129");
  });

  it("refuses anything else without repeating it, because it holds a password", () => {
    for (const wrong of [
      "203.0.113.7",
      'http://user:hunter2@203.0.113.7:6540/" https://ipv4.webshare.io/',
      "socks5://user:hunter2@proxy.example:1080",
    ]) {
      expect(() => read(wrong)).toThrow(/^Invalid environment variables: PAYOUT_PROXY$/);
    }
  });
});
