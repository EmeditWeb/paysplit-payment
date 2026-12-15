import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { fakeServices } from "../test-fakes.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
const logger = createLogger("silent");

const auth = { Authorization: "Bearer good" };
const photo = (width: number, height: number, color = "#3366ff") =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg({ quality: 95 })
    .toBuffer();
const upload = (data: Buffer | string, type = "image/jpeg") => {
  const form = new FormData();
  form.set("file", new File([typeof data === "string" ? data : new Uint8Array(data)], "photo", { type }));
  return form;
};

let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger, services: fake.services });
});

describe("GET /v1/me", () => {
  it("needs a valid session token", async () => {
    expect((await app.request("/v1/me")).status).toBe(401);
    expect((await app.request("/v1/me", { headers: { Authorization: "Bearer forged" } })).status).toBe(401);
  });

  it("returns the member with role and onboarding read from Clerk", async () => {
    fake.onboarding.set("user_1", "setup");
    const res = await app.request("/v1/me", { headers: auth });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "user_1",
      accountId: "100000001",
      username: null,
      guidesSeen: [],
      usernameChangeableAt: null,
      firstName: "Ada",
      lastName: "Okafor",
      email: "user_1@example.com",
      role: "customer",
      onboarding: "setup",
      avatar: null,
      notifications: { salary: true, security: true, email: false, push: true, sms: false },
    });
  });

  it("is unavailable when accounts are not configured", async () => {
    const bare = createApp({ env, logger });
    expect((await bare.request("/v1/me", { headers: auth })).status).toBe(503);
  });
});

describe("account IDs and usernames", () => {
  const me = async (token = "good") =>
    (await app.request("/v1/me", { headers: { Authorization: `Bearer ${token}` } })).json();
  const choose = (username: unknown, token = "good") =>
    app.request("/v1/me/username", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });

  it("gives a new sign-up an account ID on their first page, and keeps it", async () => {
    await app.request("/v1/kyc", { headers: auth });
    expect(fake.members.get("user_1")?.accountId).toBe("100000001");
    expect(await me()).toMatchObject({ accountId: "100000001" });
    expect(await me("other")).toMatchObject({ accountId: "100000002" });
    expect(await me()).toMatchObject({ accountId: "100000001" });
  });

  it("saves a username in lowercase, and refuses one that is taken", async () => {
    expect((await choose(" Ada_O ")).status).toBe(200);
    expect(await me()).toMatchObject({ username: "ada_o" });
    const taken = await choose("ADA_O", "other");
    expect(taken.status).toBe(409);
    expect((await taken.json()).error.details[0].field).toBe("username");
    expect((await choose("ada_o")).status).toBe(200);
  });

  it("lets the first username be changed once, then waits 6 months by the server's clock", async () => {
    expect((await choose("ada_o")).status).toBe(200);
    expect(await me()).toMatchObject({ username: "ada_o", usernameChangeableAt: null });
    expect((await choose("ada_new")).status).toBe(200);
    const locked = await choose("ada_again");
    expect(locked.status).toBe(409);
    expect((await locked.json()).error.message).toMatch(/once every 6 months/);
    const { usernameChangeableAt } = await me();
    expect(new Date(usernameChangeableAt).getTime()).toBeGreaterThan(Date.now() + 170 * 86_400_000);
    // Saving the same name again isn't a change.
    expect((await choose("ada_new")).status).toBe(200);
    // 6 months later it opens again.
    const row = fake.members.get("user_1");
    if (row)
      fake.members.set("user_1", { ...row, usernameChangedAt: new Date(Date.now() - 184 * 86_400_000) });
    expect((await choose("ada_again")).status).toBe(200);
    expect(await me()).toMatchObject({ username: "ada_again" });
  });

  it.each(["ab", "1ada", "ada okafor", "ada-o", "a".repeat(21), "PaySplit", "support", "", null])(
    "refuses %j as a username",
    async (name) => {
      expect((await choose(name)).status).toBe(400);
    },
  );

  it("suggests usernames from the member's name, leaving out taken ones", async () => {
    const suggestions = async () =>
      (await (await app.request("/v1/me/username-suggestions", { headers: auth })).json()).data;
    expect((await suggestions()).slice(0, 2)).toEqual(["adaokafor", "ada_okafor"]);
    await choose("adaokafor", "other");
    const next = await suggestions();
    expect(next).toHaveLength(4);
    expect(next).not.toContain("adaokafor");
  });

  it("keeps notification choices, changing only the ones sent", async () => {
    const choosePrefs = (body: unknown) =>
      app.request("/v1/me/notification-preferences", {
        method: "PATCH",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    expect((await choosePrefs({ email: true })).status).toBe(200);
    await choosePrefs({ salary: false });
    expect((await me()).notifications).toEqual({
      salary: false,
      security: true,
      email: true,
      push: true,
      sms: false,
    });
    for (const bad of [{ whatsapp: true }, { email: "yes" }, []])
      expect((await choosePrefs(bad)).status).toBe(400);
  });
});

describe("PUT /v1/me/avatar", () => {
  it("compresses a large photo to a 512px WebP and records both sizes", async () => {
    const original = await photo(3000, 2000);
    const res = await app.request("/v1/me/avatar", { method: "PUT", headers: auth, body: upload(original) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      contentType: "image/webp",
      width: 512,
      height: 512,
      originalBytes: original.length,
    });
    expect(body.bytes).toBeLessThan(original.length);

    const stored = fake.blobs.get(body.url);
    expect(stored).toBeDefined();
    expect((await sharp(stored).metadata()).format).toBe("webp");
    expect(fake.rows.get("user_1")?.bytes).toBe(body.bytes);
    expect(fake.avatarUrls.get("user_1")).toBe(body.url);
  });

  it("replaces the previous photo and deletes its file", async () => {
    const first = await (
      await app.request("/v1/me/avatar", {
        method: "PUT",
        headers: auth,
        body: upload(await photo(600, 600)),
      })
    ).json();
    const second = await (
      await app.request("/v1/me/avatar", {
        method: "PUT",
        headers: auth,
        body: upload(await photo(600, 600, "#ff3366")),
      })
    ).json();
    expect(second.url).not.toBe(first.url);
    expect(fake.blobs.has(first.url)).toBe(false);
    expect(fake.blobs.has(second.url)).toBe(true);
  });

  it("rejects files that are not images, even with an image content type", async () => {
    const res = await app.request("/v1/me/avatar", {
      method: "PUT",
      headers: auth,
      body: upload("not a photo"),
    });
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("rejects unsupported types and missing files", async () => {
    const pdf = await app.request("/v1/me/avatar", {
      method: "PUT",
      headers: auth,
      body: upload("%PDF", "application/pdf"),
    });
    expect(pdf.status).toBe(415);
    const empty = await app.request("/v1/me/avatar", { method: "PUT", headers: auth, body: new FormData() });
    expect(empty.status).toBe(400);
  });

  it("rejects files over 4 MB before processing them", async () => {
    const res = await app.request("/v1/me/avatar", {
      method: "PUT",
      headers: auth,
      body: upload(Buffer.alloc(4 * 1024 * 1024 + 1)),
    });
    expect(res.status).toBe(413);
  });

  it("needs a session", async () => {
    const res = await app.request("/v1/me/avatar", { method: "PUT", body: upload(await photo(10, 10)) });
    expect(res.status).toBe(401);
  });
});

describe("DELETE /v1/me/avatar", () => {
  it("removes the record, the file and the Clerk pointer", async () => {
    const { url } = await (
      await app.request("/v1/me/avatar", {
        method: "PUT",
        headers: auth,
        body: upload(await photo(100, 100)),
      })
    ).json();
    const res = await app.request("/v1/me/avatar", { method: "DELETE", headers: auth });
    expect(res.status).toBe(204);
    expect(fake.rows.has("user_1")).toBe(false);
    expect(fake.blobs.has(url)).toBe(false);
    expect(fake.avatarUrls.get("user_1")).toBeNull();
  });
});

describe("first-visit guides", () => {
  const send = (method: string, path: string) =>
    app.request(`/v1${path}`, { method, headers: { Authorization: "Bearer good" } });
  const seen = async () => (await (await send("GET", "/me")).json()).guidesSeen;

  it("remembers each guide once, clears them all, and refuses names that aren't guides", async () => {
    expect(await seen()).toEqual([]);
    expect((await send("PUT", "/me/guides/dashboard")).status).toBe(204);
    await send("PUT", "/me/guides/dashboard");
    await send("PUT", "/me/guides/profile");
    expect(await seen()).toEqual(["dashboard", "profile"]);
    expect((await send("PUT", "/me/guides/anything")).status).toBe(400);
    expect((await send("DELETE", "/me/guides")).status).toBe(204);
    expect(await seen()).toEqual([]);
  });
});

describe("page visits", () => {
  const visit = (page: unknown) =>
    app.request("/v1/me/page-visits", {
      method: "POST",
      headers: { Authorization: "Bearer good", "Content-Type": "application/json" },
      body: JSON.stringify({ page }),
    });

  it("logs a member's visit to a known page, written by the server", async () => {
    await app.request("/v1/me", { headers: { Authorization: "Bearer good" } });
    expect((await visit("split-rules")).status).toBe(204);
    await fake.settle();
    expect(fake.audit.at(-1)).toMatchObject({
      category: "navigation",
      action: "page_visit",
      memberId: "user_1",
    });
    expect((await visit("anything")).status).toBe(400);
  });

  it("records a broken page as a system error, as plain text", async () => {
    const crash = (body: unknown) =>
      app.request("/v1/me/crashes", {
        method: "POST",
        headers: { Authorization: "Bearer good", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    await app.request("/v1/me", { headers: { Authorization: "Bearer good" } });
    const sent = await crash({
      where: "server",
      path: "/dashboard",
      message: "Boom\nFake line",
      reference: "123abc",
    });
    expect(sent.status).toBe(204);
    await fake.settle();
    expect(fake.audit.at(-1)).toMatchObject({
      category: "system",
      level: "error",
      memberId: "user_1",
      detail: "Page /dashboard broke (while loading): Boom Fake line. Reference 123abc",
    });
    expect((await crash({ where: "server", path: "https://evil.example", message: "x" })).status).toBe(400);
    expect((await crash({ where: "browser", path: "/dashboard", message: "x".repeat(301) })).status).toBe(
      400,
    );
    expect(
      (
        await app.request("/v1/me/crashes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ where: "browser", path: "/", message: "x" }),
        })
      ).status,
    ).toBe(401);
  });

  it("refuses a sign-in webhook it can't check", async () => {
    const res = await app.request("/v1/webhooks/clerk", { method: "POST", body: "{}" });
    expect([401, 503]).toContain(res.status);
  });
});
