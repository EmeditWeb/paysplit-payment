import { createHmac, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { renderEmail, sendEmails } from "./email.js";
import { loadEnv } from "./env.js";
import { createLogger } from "./logger.js";
import { fakeServices } from "./test-fakes.js";

const secret = randomBytes(24);
const env = loadEnv({
  LOG_LEVEL: "silent",
  NODE_ENV: "test",
  CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${secret.toString("base64")}`,
});
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
});

const queued = (key: string, follows: "email" | "security" | "always" = "always") =>
  fake.services.email.queue("user_1", { key, subject: "Transfer failed", body: "It came back.", follows });

describe("what an email looks like", () => {
  const email = {
    id: "e1",
    memberId: "user_1",
    to: "a@example.com",
    firstName: "Ada",
    subject: "Hi",
    body: "Sent to <script>alert(1)</script> & co",
    link: "/transactions",
  };

  it("escapes everything from the database in the HTML, and says it's test mode", () => {
    const { html, text } = renderEmail(email, "https://paysplits.vercel.app");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; co");
    expect(html).toContain('href="https://paysplits.vercel.app/transactions"');
    expect(text).toContain("Test mode. No real money moved.");
    expect(html).toContain("Test mode. No real money moved.");
  });

  it("links only into PaySplit, even if a stored link names another site", () => {
    const { html } = renderEmail({ ...email, link: "/\\evil.example/x" }, "https://paysplits.vercel.app");
    expect(html).toContain('href="https://paysplits.vercel.app"');
    expect(html).not.toContain("evil.example");
  });
});

describe("sending", () => {
  it("sends a waiting email once, to the member's own address", async () => {
    await queued("payout-failed:r1");
    await queued("payout-failed:r1");
    expect(await sendEmails(fake.services, "user_1")).toBe(1);
    expect(await sendEmails(fake.services, "user_1")).toBe(0);
    expect(fake.emails.sent).toMatchObject([{ to: "user_1@example.com", subject: "Transfer failed" }]);
  });

  it("tries a failing email 3 times, then gives up and logs it, without throwing", async () => {
    await queued("payout-failed:r2");
    fake.emails.failing = true;
    for (let i = 0; i < 4; i++) expect(await sendEmails(fake.services)).toBe(0);
    await fake.settle();
    expect(fake.emails.queued[0]).toMatchObject({ status: "failed", tries: 3 });
    expect(fake.audit.at(-1)).toMatchObject({
      category: "system",
      action: "email_failed",
      memberId: "user_1",
    });
  });

  it("keeps emails waiting when email isn't set up", async () => {
    await queued("payout-failed:r3");
    expect(await sendEmails({ ...fake.services, mailer: null })).toBe(0);
    expect(fake.emails.queued[0]).toMatchObject({ status: "pending" });
  });

  it("follows the member's switches, except for emails that always go", async () => {
    await fake.services.accounts.ensure({
      id: "user_1",
      email: "a@example.com",
      firstName: "Ada",
      lastName: "O",
      publicMetadata: {},
    });
    const m = fake.members.get("user_1");
    if (m) fake.members.set("user_1", { ...m, notificationPreferences: { email: false, security: false } });
    await queued("salary:s1", "email");
    await queued("sign-in:x", "security");
    await queued("payout-failed:r4", "always");
    expect(fake.emails.queued.map((e) => e.key)).toEqual(["payout-failed:r4"]);
  });
});

describe("welcome email", () => {
  it("welcomes a new member once, however often Clerk reports the sign-up", async () => {
    const body = JSON.stringify({ type: "user.created", data: { id: "user_1" } });
    for (const id of ["msg_u1", "msg_u2"]) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", secret).update(`${id}.${timestamp}.${body}`).digest("base64");
      const res = await app.request("/v1/webhooks/clerk", {
        method: "POST",
        headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` },
        body,
      });
      expect(res.status).toBe(200);
      await fake.settle();
    }
    expect(fake.emails.sent.map((e) => e.subject)).toEqual(["Welcome to PaySplit"]);
  });
});

describe("a deleted sign-in", () => {
  const deleted = async (id: string) => {
    const body = JSON.stringify({ type: "user.deleted", data: { id: "user_1", deleted: true } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret).update(`${id}.${timestamp}.${body}`).digest("base64");
    return app.request("/v1/webhooks/clerk", {
      method: "POST",
      headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` },
      body,
    });
  };

  it("deletes a member with no money history, and a repeat changes nothing", async () => {
    const member = await fake.services.getMember("user_1");
    if (member) await fake.services.accounts.ensure(member);
    expect(await fake.services.accounts.exists("user_1")).toBe(true);
    expect((await deleted("msg_d1")).status).toBe(200);
    expect(await fake.services.accounts.exists("user_1")).toBe(false);
    expect((await deleted("msg_d2")).status).toBe(200);
  });

  it("closes a member with money history instead of deleting it", async () => {
    const member = await fake.services.getMember("user_1");
    if (member) await fake.services.accounts.ensure(member);
    fake.money.salaries.push({ memberId: "user_1" } as (typeof fake.money.salaries)[number]);
    expect((await deleted("msg_d3")).status).toBe(200);
    expect(await fake.services.accounts.exists("user_1")).toBe(true);
    expect(await fake.services.accounts.erase("user_1")).toBe("closed");
  });
});

describe("new sign-in alert", () => {
  const signIn = (sessionId: string) => {
    const id = `msg_${sessionId}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({ type: "session.created", data: { id: sessionId, user_id: "user_1" } });
    const signature = createHmac("sha256", secret).update(`${id}.${timestamp}.${body}`).digest("base64");
    return app.request("/v1/webhooks/clerk", {
      method: "POST",
      headers: { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` },
      body,
    });
  };

  it("emails the member about a device and city it hasn't seen, and not again for the same one", async () => {
    expect((await signIn("sess_1")).status).toBe(200);
    await fake.settle();
    expect(fake.emails.sent).toHaveLength(1);
    expect(fake.emails.sent[0]?.subject).toBe("New sign-in to PaySplit");
    expect(fake.emails.sent[0]?.text).toContain("Chrome on desktop in Lagos, NG");
    expect((await signIn("sess_2")).status).toBe(200);
    await fake.settle();
    expect(fake.emails.sent).toHaveLength(1);
  });

  it("doesn't email staff", async () => {
    fake.control.role = "admin";
    expect((await signIn("sess_3")).status).toBe(200);
    await fake.settle();
    expect(fake.emails.sent).toEqual([]);
  });
});
