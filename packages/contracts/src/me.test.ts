import { describe, expect, it } from "vitest";
import { avatarUrlFrom } from "./me.js";

describe("avatarUrlFrom", () => {
  it("accepts our Blob store's https URLs", () => {
    const url = "https://abc123.public.blob.vercel-storage.com/avatars/user_1/f00d.webp";
    expect(avatarUrlFrom({ avatarUrl: url })).toBe(url);
  });

  it("ignores anything else", () => {
    for (const avatarUrl of [
      undefined,
      null,
      42,
      "http://abc.public.blob.vercel-storage.com/a.webp",
      "https://evil.example.com/a.webp",
      "https://abc.public.blob.vercel-storage.com.evil.com/a.webp",
      "javascript:alert(1)",
    ]) {
      expect(avatarUrlFrom({ avatarUrl })).toBeNull();
    }
    expect(avatarUrlFrom(undefined)).toBeNull();
  });
});
