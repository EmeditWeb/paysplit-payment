import type { AdminMemberDetail, KycState } from "@paysplit/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { fakeServices, testIds } from "../test-fakes.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;

// "good" is user_1, the member of staff in these tests. user_2 is the member being looked at.
const call = (method: string, path: string, body?: unknown, token = "good") =>
  app.request(`/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const money = { amountMinor: 500_000, currency: "NGN" };
const decide = (body: unknown, id = "user_2") => call("POST", `/admin/members/${id}/kyc-decision`, body);
const status = () => fake.members.get("user_2")?.kycStatus;

/** A member whose ID number was found and who is now waiting for a person. */
async function waiting(id: "user_1" | "user_2") {
  const member = await fake.services.getMember(id);
  if (!member) throw new Error("no such fake member");
  await fake.services.kyc.saveProfile(member, { country: "NG", phoneNumber: "+2348031234567" });
  await fake.services.kyc.startCheck({
    memberId: id,
    method: "bvn",
    idNumberMasked: "222****2222",
    idNumberHash: `hash-${id}`,
    idNumberEncrypted: fake.services.idSecrets.encrypt(testIds.bvn),
    nameMatched: true,
    status: "pending_review",
    reason: "We couldn't complete your face check, so a person will review it.",
  });
}

beforeEach(async () => {
  fake = fakeServices();
  fake.control.role = "admin";
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
  await waiting("user_2");
});

describe("who gets in", () => {
  const reads = [
    "/admin/summary",
    "/admin/members",
    "/admin/members/user_2",
    "/admin/salaries",
    "/admin/audit-log",
  ];
  const writes: [string, unknown][] = [
    ["/admin/members/user_2/kyc-decision", { decision: "approve" }],
    ["/admin/members/user_2/test-salaries", { money }],
    ["/admin/members/user_2/reminders", { steps: ["username"] }],
    [
      "/admin/announcements",
      { title: "New feature", body: "Have a look.", page: "dashboard", key: crypto.randomUUID() },
    ],
  ];

  it("turns away visitors and members", async () => {
    fake.control.role = "customer";
    for (const path of reads) {
      expect((await call("GET", path, undefined, "")).status).toBe(401);
      expect((await call("GET", path)).status).toBe(403);
    }
    for (const [path, body] of writes) {
      expect((await call("POST", path, body, "")).status).toBe(401);
      expect((await call("POST", path, body)).status).toBe(403);
    }
    expect(status()).toBe("pending_review");
  });

  it("lets support look but not decide or pay", async () => {
    fake.control.role = "support";
    for (const path of reads) expect((await call("GET", path)).status).toBe(200);
    for (const [path, body] of writes) expect((await call("POST", path, body)).status).toBe(403);
    expect(status()).toBe("pending_review");
    expect(fake.audit).toEqual([]);
  });
});

describe("a member's details", () => {
  it("shows the check with every number masked", async () => {
    const res = await call("GET", "/admin/members/user_2");
    const text = await res.text();
    expect(JSON.parse(text) as AdminMemberDetail).toMatchObject({
      member: { id: "user_2", name: "Bola Ade", kycStatus: "pending_review" },
      kyc: { method: "bvn", maskedIdNumber: "222****2222" },
    });
    expect(text).not.toContain(testIds.bvn);
    expect(text).not.toContain("8031234567");
    expect((await call("GET", "/admin/members/nobody")).status).toBe(404);
  });

  it("refuses a made-up cursor", async () => {
    expect((await call("GET", "/admin/members?cursor=abc")).status).toBe(400);
    expect((await call("GET", "/admin/members?status=everyone")).status).toBe(400);
  });
});

describe("deciding a verification", () => {
  it("approving unlocks the app, makes the salary account and is written down", async () => {
    expect((await decide({ decision: "approve" })).status).toBe(204);
    expect(status()).toBe("approved");
    expect(fake.onboarding.get("user_2")).toBe("setup");
    expect(fake.accounts.has("user_2")).toBe(true);
    expect(fake.audit).toEqual([
      {
        actorId: "user_1",
        actorName: "Ada Okafor",
        action: "kyc_approved",
        memberId: "user_2",
        detail: null,
      },
    ]);
    expect(fake.money.notifications).toMatchObject([{ memberId: "user_2", title: "Identity verified" }]);
  });

  it("stays approved when the bank is down, and the member's next visit finishes the rest", async () => {
    fake.control.accountProviderDown = true;
    const setOnboarding = fake.services.setOnboarding;
    fake.services.setOnboarding = async () => {
      throw new Error("Clerk is down");
    };
    // The reply itself may fail while Clerk is down, but the decision is kept.
    await decide({ decision: "approve" });
    expect(status()).toBe("approved");
    fake.services.setOnboarding = setOnboarding;
    const state = (await (await call("GET", "/kyc", undefined, "other")).json()) as KycState;
    expect(state.status).toBe("approved");
    expect(fake.onboarding.get("user_2")).toBe("setup");
  });

  it("rejecting or asking for another try needs a reason, which the member sees", async () => {
    expect((await decide({ decision: "reject" })).status).toBe(400);
    expect((await decide({ decision: "retry", reason: " no " })).status).toBe(400);
    expect((await decide({ decision: "retry", reason: "Please use better light." })).status).toBe(204);
    const state = (await (await call("GET", "/kyc", undefined, "other")).json()) as KycState;
    expect(state).toMatchObject({ status: "action_required", reason: "Please use better light." });
    expect(fake.onboarding.has("user_2")).toBe(false);
    expect(fake.accounts.has("user_2")).toBe(false);
    expect(fake.audit).toMatchObject([{ action: "kyc_retry_asked", detail: "Please use better light." }]);
  });

  it("can be decided only once", async () => {
    expect((await decide({ decision: "reject", reason: "The ID is not theirs." })).status).toBe(204);
    expect((await decide({ decision: "approve" })).status).toBe(409);
    expect(status()).toBe("rejected");
    expect(fake.audit).toHaveLength(1);
    // The member is emailed the decision and the reason, once.
    expect(fake.emails.sent).toHaveLength(1);
    expect(fake.emails.sent[0]?.subject).toBe("Your verification wasn't approved");
    expect(fake.emails.sent[0]?.text).toContain("The ID is not theirs.");
  });

  it("no one can approve themselves", async () => {
    await waiting("user_1");
    expect((await decide({ decision: "approve" }, "user_1")).status).toBe(403);
    expect(fake.members.get("user_1")?.kycStatus).toBe("pending_review");
  });
});

describe("a setup reminder from staff", () => {
  const remind = (steps: string[], id = "user_2") =>
    call("POST", `/admin/members/${id}/reminders`, { steps });
  const unfinished = async () => (await (await call("GET", "/admin/members/user_2")).json()).unfinished;

  it("lists only what the member can still do", async () => {
    // Their verification is waiting for staff, so it isn't theirs to finish.
    expect(await unfinished()).toEqual(["photo", "username", "salary", "wallet", "beneficiary", "rule"]);
    const member = fake.members.get("user_2");
    if (member) member.username = "bola";
    expect(await unfinished()).not.toContain("username");
  });

  it("reaches the member's bell with the page to open, in order, and is written down", async () => {
    const res = await remind(["salary", "username"]);
    expect(await res.json()).toEqual({ sent: ["username", "salary"] });
    expect(fake.money.notifications.map((n) => [n.memberId, n.title, n.link])).toEqual([
      ["user_2", "Add your salary details", "/settings?tab=salary"],
      ["user_2", "Choose your username", "/settings?section=username"],
    ]);
    expect(fake.audit.filter((e) => e.action === "reminder_sent")).toMatchObject([
      { actorId: "user_1", memberId: "user_2", detail: "Username, Salary details" },
    ]);
  });

  it("isn't repeated until the last one is opened, and never sent for a finished step", async () => {
    await remind(["username"]);
    expect((await remind(["username"])).status).toBe(409);
    expect(await (await remind(["username", "wallet"])).json()).toEqual({ sent: ["wallet"] });
    for (const n of fake.money.notifications) n.readAt = new Date();
    expect((await remind(["username"])).status).toBe(200);
    expect((await remind(["kyc"])).status).toBe(409);
    expect((await remind([])).status).toBe(400);
    expect((await remind(["password"])).status).toBe(400);
    expect((await remind(["username"], "nobody")).status).toBe(404);
  });
});

describe("a message to all users", () => {
  const message = { title: "Usernames", body: "You can change yours.", page: "username" };
  const send = (change: object = {}) =>
    call("POST", "/admin/announcements", { ...message, key: crypto.randomUUID(), ...change });

  it("reaches every open account once, with the page it opens, and is written down", async () => {
    const other = await fake.services.getMember("user_1");
    if (other) await fake.services.kyc.saveProfile(other, { country: "NG", phoneNumber: "+2348031234568" });
    const key = crypto.randomUUID();
    const everyone = [...fake.members.keys()];
    expect(await (await send({ key })).json()).toEqual({ sentTo: everyone.length });
    expect((await send({ key })).status).toBe(409);
    expect(fake.money.notifications.map((n) => n.memberId).sort()).toEqual(everyone.sort());
    expect(fake.money.notifications[0]).toMatchObject({
      title: "Usernames",
      link: "/settings?section=username",
    });
    expect(fake.audit.filter((e) => e.action === "announcement_sent")).toMatchObject([
      { actorId: "user_1", detail: "Usernames: You can change yours. (opens Username)" },
    ]);
  });

  it("skips closed accounts", async () => {
    const closed = fake.members.get("user_2");
    if (closed) closed.closedAt = new Date();
    await send();
    expect(fake.money.notifications.map((n) => n.memberId)).not.toContain("user_2");
  });

  it.each([
    { title: " " },
    { body: "" },
    { body: "x".repeat(301) },
    { page: "https://evil.test" },
    { key: "1" },
  ])("refuses %j", async (bad) => {
    expect((await send(bad)).status).toBe(400);
    expect(fake.money.notifications).toEqual([]);
  });
});

describe("a test salary from staff", () => {
  const pay = () => call("POST", "/admin/members/user_2/test-salaries", { money });

  it("only goes to a verified member with a salary account", async () => {
    expect((await pay()).status).toBe(409);
    expect(fake.audit).toEqual([]);
    expect((await call("POST", "/admin/members/nobody/test-salaries", { money })).status).toBe(404);
  });

  it("reaches the member, not the member of staff, and is written down", async () => {
    await decide({ decision: "approve" });
    const res = await pay();
    expect(await res.json()).toMatchObject({ status: "arrived", split: { salary: money } });
    expect(fake.money.salaries).toMatchObject([{ memberId: "user_2", amountKobo: 500_000n }]);
    const staffEntries = fake.audit.filter((e) => (e.category ?? "staff") === "staff");
    expect(staffEntries.at(-1)).toMatchObject({ action: "test_salary_started", actorId: "user_1" });
    expect(staffEntries.at(-1)?.detail).toContain("5,000.00");
  }, 15_000);

  it("does not exist with live keys", async () => {
    await decide({ decision: "approve" });
    const { startTestPayIn: _, ...live } = fake.services.payments;
    fake.services.payments = live;
    expect((await pay()).status).toBe(404);
    expect(fake.audit.map((a) => a.action)).toEqual(["kyc_approved"]);
  });
});

describe("the staff bell", () => {
  const bell = async () => (await call("GET", "/admin/notifications")).json();

  it("lists what staff should look at, with an unread count each staff member clears for themselves", async () => {
    await fake.services.staffNotifications.add({
      kind: "kyc_review",
      memberId: "user_2",
      title: "Bola Adeyemi is waiting for review",
      body: "We couldn't complete their face check (not seen: a smile). Open their verification to decide.",
    });
    await fake.services.staffNotifications.add({
      kind: "payout_failed",
      memberId: "user_2",
      title: "A transfer to Landlord failed",
      body: "₦100,000.00 went back to the member's salary account.",
    });
    const first = await bell();
    expect(first.unread).toBe(2);
    expect(first.data[0]).toMatchObject({ kind: "payout_failed", memberId: "user_2", read: false });

    expect((await call("POST", `/admin/notifications/${first.data[0].id}/read`)).status).toBe(204);
    expect((await bell()).unread).toBe(1);
    expect((await call("POST", "/admin/notifications/read-all")).status).toBe(204);
    expect((await bell()).unread).toBe(0);
    expect((await call("POST", "/admin/notifications/not-an-id/read")).status).toBe(400);
  });

  it("is for staff only", async () => {
    fake.control.role = "customer";
    expect((await call("GET", "/admin/notifications")).status).toBe(403);
    expect((await call("GET", "/admin/notifications", undefined, "")).status).toBe(401);
  });
});
