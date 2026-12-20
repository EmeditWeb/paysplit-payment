import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createAbly } from "./ably.js";

const key = "app.id:the-secret";

describe("Ably", () => {
  it("gives a member an address that can only listen to their own channel and the shared one, for an hour", async () => {
    const access = await createAbly({ key, now: () => 1_000_000 }).access("user_1");
    const url = new URL(access?.url ?? "");
    expect(url.searchParams.get("channels")).toBe("member:user_1,everyone");
    const [head = "", claims = "", signature] = (url.searchParams.get("accessToken") ?? "").split(".");
    const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
    expect(read(head)).toMatchObject({ alg: "HS256", kid: "app.id" });
    expect(read(claims)).toEqual({
      iat: 1000,
      exp: 4600,
      "x-ably-clientId": "user_1",
      "x-ably-capability": '{"member:user_1":["subscribe"],"everyone":["subscribe"]}',
    });
    expect(signature).toBe(
      createHmac("sha256", "the-secret").update(`${head}.${claims}`).digest("base64url"),
    );
    expect(access?.url).not.toContain("the-secret");
  });

  it("lets staff listen to the staff channel only", async () => {
    const url = new URL((await createAbly({ key }).access("user_9", "staff"))?.url ?? "");
    expect(url.searchParams.get("channels")).toBe("staff");
    const claims = url.searchParams.get("accessToken")?.split(".")[1] ?? "";
    expect(JSON.parse(Buffer.from(claims, "base64url").toString())["x-ably-capability"]).toBe(
      '{"staff":["subscribe"]}',
    );
  });

  it("says only that something changed", async () => {
    const answering = (status: number) =>
      vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response("{}", { status }));
    const http = answering(201);
    await createAbly({ key, fetch: http }).publish("user_1");
    expect(http.mock.calls.map(([to]) => String(to))).toEqual([
      "https://rest.ably.io/channels/member%3Auser_1/messages",
      "https://rest.ably.io/channels/staff/messages",
    ]);
    expect(http.mock.calls[0]?.[1]?.body).toBe('{"name":"changed"}');
    expect(http.mock.calls[0]?.[1]?.headers).toMatchObject({ "X-Ably-ClientId": btoa("paysplit-api") });
    await expect(createAbly({ key, fetch: answering(500) }).publish("user_1")).rejects.toThrow("500");
  });
});
