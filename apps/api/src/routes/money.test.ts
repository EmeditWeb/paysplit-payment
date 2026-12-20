import { AppError, type MoneySummary, type NotificationView } from "@paysplit/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { createMoney, testSalariesPerDay } from "../money.js";
import { fakeServices } from "../test-fakes.js";

const hash = "a-long-webhook-secret-hash";
const cron = "a-long-cron-secret-value";
const env = loadEnv({
  LOG_LEVEL: "silent",
  NODE_ENV: "test",
  FLUTTERWAVE_WEBHOOK_HASH: hash,
  CRON_SECRET: cron,
});
const logger = createLogger("silent");
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;

const signedIn = { Authorization: "Bearer good", "X-Payment-Pin": "2580" };
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = signedIn) =>
  app.request(`/v1${path}`, {
    method,
    headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const ngn = (n: number) => ({ amountMinor: n * 100, currency: "NGN" });
const service = () => createMoney(fake.services, logger, { wait: async () => {} });
const ada = { id: "user_1", email: "a@example.com" };
const payout = (over = {}) => ({
  reference: "r1",
  status: "queued" as const,
  memberId: "user_1",
  amountKobo: 100n,
  bankCode: "044",
  accountNumber: "0690000031",
  narration: "Rent",
  ...over,
});

beforeEach(async () => {
  fake = fakeServices();
  app = createApp({ env, logger, services: fake.services });
  await fake.services.kyc.saveProfile(
    { ...ada, firstName: "Ada", lastName: "Okafor", publicMetadata: {} },
    { country: "NG", phoneNumber: "+2348031234567" },
  );
  const m = fake.members.get("user_1");
  if (m) fake.members.set("user_1", { ...m, kycStatus: "approved" });
  // Like a real verified member, Ada has a salary account with the payment provider.
  await fake.services.kyc.provisionAccount("user_1", fake.services.payments.name, async () => ({
    accountNumber: "9900000001",
    bankName: "Test Bank",
    accountName: "Ada Okafor",
    providerReference: "order-1",
  }));
  fake.money.published.length = 0;
  await fake.setPin("user_1", "2580");
});

describe("the payment PIN", () => {
  const noPin = { Authorization: "Bearer good" };
  const move = { walletId: crypto.randomUUID(), money: ngn(1), key: crypto.randomUUID() };

  it("is asked before money leaves: sending, Run Now and wallet moves", async () => {
    for (const [method, path] of [
      ["POST", "/split-runs"],
      ["POST", "/wallet-moves"],
      ["POST", "/transfers"],
    ] as const) {
      const res = await call(method, path, path === "/split-runs" ? undefined : move, noPin);
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("PAYMENT_PIN_REQUIRED");
    }
  });

  it("asks a member without a PIN to set one up", async () => {
    fake.pins.clear();
    const res = await call("POST", "/split-runs");
    expect((await res.json()).error.code).toBe("PAYMENT_PIN_NOT_SET");
  });

  it("counts wrong PINs, locks for 30 minutes after the fifth, and then refuses even the right one", async () => {
    const wrong = { ...noPin, "X-Payment-Pin": "1357" };
    for (const left of [4, 3, 2]) {
      const res = await call("POST", "/split-runs", undefined, wrong);
      expect(res.status).toBe(403);
      expect((await res.json()).error.message).toContain(`${left} tries left`);
    }
    expect((await (await call("POST", "/split-runs", undefined, wrong)).json()).error.message).toContain(
      "1 more wrong PIN",
    );
    const locked = await call("POST", "/split-runs", undefined, wrong);
    expect(locked.status).toBe(423);
    expect((await call("POST", "/split-runs")).status).toBe(423);
    const state = await (await call("GET", "/payment-pin")).json();
    expect(state.lockedUntil).not.toBeNull();
    // The member is emailed about the lock once, even though a second locked try followed.
    await fake.settle();
    expect(fake.emails.sent.map((e) => e.subject)).toEqual(["Payments are locked for 30 minutes"]);
  });

  it("forgets earlier wrong tries once the right PIN is given", async () => {
    const wrong = { ...noPin, "X-Payment-Pin": "1357" };
    await call("POST", "/split-runs", undefined, wrong);
    await call("POST", "/split-runs");
    expect(fake.pins.get("user_1")?.failedTries).toBe(0);
  });
});

describe("who gets in", () => {
  const unverified = { Authorization: "Bearer other" };
  it.each([
    ["GET", "/statements?from=2026-12-01&to=2026-12-10"],
    ["POST", "/split-runs"],
    ["POST", "/wallet-moves"],
    ["POST", "/test-salaries"],
    ["POST", "/transfers"],
    ["GET", "/transfer-recipients?to=bola"],
  ])("%s %s needs a signed-in, verified member", async (method, path) => {
    expect((await call(method, path, undefined, {})).status).toBe(401);
    expect((await call(method, path, undefined, unverified)).status).toBe(403);
  });

  it.each([
    ["GET", "/money/summary", 200],
    ["GET", "/transactions", 200],
    ["GET", `/transactions/${crypto.randomUUID()}`, 404],
    ["GET", `/transactions/${crypto.randomUUID()}/receipt`, 404],
    ["GET", "/notifications", 200],
    ["POST", `/notifications/${crypto.randomUUID()}/read`, 204],
    ["POST", "/notifications/read", 400],
    ["GET", "/realtime", 200],
  ])("%s %s is open to members who are not verified yet", async (method, path, status) => {
    expect((await call(method, path, undefined, {})).status).toBe(401);
    expect((await call(method, path, undefined, unverified)).status).toBe(status);
  });
});

describe("test salary", () => {
  it("arrives, credits the member who asked, and tells their pages", async () => {
    expect(await service().sendTestSalary(ada, 500_000n)).toEqual({ status: "arrived" });
    expect(fake.money.salaries).toMatchObject([{ memberId: "user_1", amountKobo: 500_000n }]);
    expect(fake.money.published).toEqual(["user_1"]);
  });

  it("credits a salary without waiting for its email to be sent", async () => {
    let answer = () => {};
    fake.emails.stalled = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await fake.services.email.queue("user_1", {
      key: "salary:test",
      subject: "Salary split",
      body: "Split.",
      follows: "email",
    });
    expect(await service().sendTestSalary(ada, 500_000n)).toEqual({ status: "arrived" });
    expect(fake.emails.sent).toEqual([]);
    fake.emails.stalled = null;
    answer();
    await fake.settle();
    expect(fake.emails.sent.map((e) => e.subject)).toEqual(["Salary split"]);
  });

  it("says it is on its way when the provider is slow", async () => {
    fake.services.payments = { ...fake.services.payments, findPayIn: async () => null };
    expect(await service().sendTestSalary(ada, 500_000n)).toEqual({ status: "on_its_way" });
  });

  it("answers at once, and the salary arrives afterwards", async () => {
    let land = () => {};
    const landed = new Promise<void>((resolve) => {
      land = resolve;
    });
    const { findPayIn } = fake.services.payments;
    fake.services.payments = {
      ...fake.services.payments,
      findPayIn: async (by) => {
        await landed;
        return findPayIn(by);
      },
    };
    expect((await call("POST", "/test-salaries", { money: ngn(5000) })).status).toBe(202);
    expect(fake.money.salaries).toEqual([]);
    land();
    await fake.settle();
    expect(fake.money.salaries).toMatchObject([{ memberId: "user_1", amountKobo: 500_000n }]);
    expect(fake.money.published).toContain("user_1");
  });

  it("says so when the payment can't start", async () => {
    fake.services.payments = {
      ...fake.services.payments,
      startTestPayIn: async () => {
        throw new AppError("SERVICE_UNAVAILABLE");
      },
    };
    expect((await call("POST", "/test-salaries", { money: ngn(5000) })).status).toBe(503);
  });

  it("does not exist with live keys", async () => {
    const { startTestPayIn: _, ...live } = fake.services.payments;
    fake.services.payments = live;
    expect((await call("POST", "/test-salaries", { money: ngn(5000) })).status).toBe(404);
  });

  it("has a daily limit and sensible amounts", async () => {
    fake.counts.clear();
    expect((await call("POST", "/test-salaries", { money: ngn(99) })).status).toBe(400);
    expect((await call("POST", "/test-salaries", { money: ngn(5_000_001) })).status).toBe(400);
    for (let i = 0; i < testSalariesPerDay; i++)
      fake.money.salaries.push({ memberId: "user_1", providerReference: `${i}`, amountKobo: 1n });
    expect((await call("POST", "/test-salaries", { money: ngn(5000) })).status).toBe(429);
  });
});

describe("Flutterwave webhook", () => {
  const send = (body: unknown, given: string | null = hash) =>
    call("POST", "/webhooks/flutterwave", body, given === null ? {} : { "verif-hash": given });
  const payIn = async (reference: string) => {
    await fake.services.payments.startTestPayIn?.({ reference, email: ada.email, amountKobo: 700_000n });
    const found = await fake.services.payments.findPayIn({ reference });
    return { event: "charge.completed", data: { id: found?.providerReference, amount: 1 } };
  };

  it("refuses a missing or wrong signature", async () => {
    const event = await payIn("ps-acct-user_1");
    expect((await send(event, null)).status).toBe(401);
    expect((await send(event, "wrong")).status).toBe(401);
    expect((await send(event, `${hash.slice(0, -1)}x`)).status).toBe(401);
    expect(fake.money.salaries).toEqual([]);
  });

  it("refuses everything when no secret is set", async () => {
    const { FLUTTERWAVE_WEBHOOK_HASH: _, ...unset } = env;
    app = createApp({ env: unset, logger, services: fake.services });
    expect((await send(await payIn("ps-acct-user_1"), "")).status).toBe(401);
  });

  it("credits the amount Flutterwave confirms, not the one in the message, and only once", async () => {
    const event = await payIn("ps-acct-user_1");
    expect((await send(event)).status).toBe(200);
    expect((await send(event)).status).toBe(200);
    expect(fake.money.salaries).toMatchObject([{ memberId: "user_1", amountKobo: 700_000n }]);
  });

  it("ignores payments Flutterwave doesn't know, other references and unknown messages", async () => {
    expect((await send({ event: "charge.completed", data: { id: 1 } })).status).toBe(200);
    expect((await send(await payIn("someone-else"))).status).toBe(200);
    expect((await send({ hello: 1 })).status).toBe(200);
    expect(fake.money.salaries).toEqual([]);
  });

  it("doesn't credit a salary for a member who has no salary account here", async () => {
    await fake.services.kyc.saveProfile(
      {
        ...ada,
        id: "user_2",
        email: "bola@example.com",
        firstName: "Bola",
        lastName: "Ade",
        publicMetadata: {},
      },
      { country: "NG", phoneNumber: "+2348031234568" },
    );
    expect((await send(await payIn("ps-acct-user_2"))).status).toBe(200);
    await fake.settle();
    expect(fake.money.salaries).toEqual([]);
    expect(fake.audit.at(-1)).toMatchObject({ category: "system", action: "webhook_refused" });
  });

  it("can be sent again after a failure half way", async () => {
    const event = await payIn("ps-acct-user_1");
    const { receiveSalary } = fake.services.money;
    fake.services.money.receiveSalary = async () => {
      throw new Error("database down");
    };
    expect((await send(event)).status).toBe(500);
    fake.services.money.receiveSalary = receiveSalary;
    expect((await send(event)).status).toBe(200);
    expect(fake.money.salaries).toHaveLength(1);
  });

  it("settles a payout from the provider's answer, not the message", async () => {
    fake.money.payouts.push(payout({ accountNumber: "0690000002" }));
    await service().sendPayouts("user_1");
    expect(fake.money.settled).toEqual([]);
    const event = { event: "transfer.completed", data: { id: 9, reference: "r1", status: "FAILED" } };
    expect((await send(event)).status).toBe(200);
    expect(fake.money.settled).toMatchObject([{ reference: "r1", result: { status: "succeeded" } }]);
  });
});

describe("payouts", () => {
  /** Counts what is sent, and can be unavailable. */
  const watch = () => {
    const { sendPayout } = fake.services.payments;
    const seen = { references: [] as string[], down: false };
    fake.services.payments = {
      ...fake.services.payments,
      sendPayout: async (p) => {
        seen.references.push(p.reference);
        if (seen.down) throw new Error("timeout");
        return sendPayout(p);
      },
    };
    return seen;
  };

  it("say on the receipt when a failed one was under the bank minimum", async () => {
    const failed = (amountKobo: bigint) => ({
      id: crypto.randomUUID(),
      type: "beneficiary" as const,
      title: "ADA",
      category: "Housing",
      amountKobo,
      status: "failed" as const,
      createdAt: new Date(),
      funding: null,
    });
    fake.services.money.transactions = async () => ({
      rows: [failed(-1_000n), failed(-10_000n)],
      next: null,
    });
    const { data } = await service().transactions("user_1", {});
    expect(data.map((t) => t.reason)).toEqual([
      "Bank transfers start at ₦100. The money is back in your salary account.",
      "The bank transfer didn't go through. The money is back in your salary account.",
    ]);
  });

  it("are sent once even when two requests race", async () => {
    const seen = watch();
    fake.money.payouts.push(payout());
    await Promise.all([service().sendPayouts("user_1"), service().sendPayouts("user_1")]);
    expect(seen.references).toEqual(["r1"]);
  });

  it("stay open after an unclear answer, then are sent again under the same reference", async () => {
    const seen = watch();
    seen.down = true;
    fake.money.payouts.push(payout());
    await service().sendPayouts("user_1");
    expect(fake.money.settled).toEqual([]);
    seen.down = false;
    await service().reconcile(0);
    await service().reconcile(0);
    expect(seen.references).toEqual(["r1", "r1"]);
    expect(fake.money.settled).toMatchObject([{ reference: "r1", result: { status: "succeeded" } }]);
  });

  it("are finished by the daily job, which needs its secret", async () => {
    fake.money.payouts.push(payout());
    const run = (headers: Record<string, string>) => call("GET", "/jobs/daily-check", undefined, headers);
    expect((await run({})).status).toBe(401);
    expect((await run({ Authorization: "Bearer nope" })).status).toBe(401);
    expect(await (await run({ Authorization: `Bearer ${cron}` })).json()).toMatchObject({ payouts: 1 });
    expect(fake.money.settled).toHaveLength(1);
  });

  it("the daily job credits a salary whose webhook never came, once, and reports a broken ledger", async () => {
    const payIn = { reference: "ps-acct-user_1", email: ada.email, amountKobo: 700_000n };
    await fake.services.payments.startTestPayIn?.(payIn);
    await service().dailyCheck();
    fake.money.broken.push("salary:user_1");
    expect(await service().dailyCheck()).toEqual({
      payIns: 1,
      failed: 0,
      payouts: 0,
      brokenAccounts: 1,
      paydaySalaries: 0,
    });
    expect(fake.money.salaries).toHaveLength(1);
  });

  it("plays the employer on payday in test mode, only for members with no salary yet this month", async () => {
    // 15 June 2026, 06:00 in Lagos.
    const at = new Date("2026-06-15T05:00:00Z");
    const daily = () =>
      createMoney(fake.services, logger, { wait: async () => {}, now: () => at }).dailyCheck();
    fake.money.paydayMembers.push(
      { id: "user_1", email: ada.email, payday: 15, expectedSalaryKobo: 50_000_000n },
      { id: "user_2", email: "b@example.com", payday: 16, expectedSalaryKobo: 50_000_000n },
    );
    expect(await daily()).toMatchObject({ paydaySalaries: 1 });
    await fake.settle();
    expect(fake.money.salaries).toMatchObject([{ memberId: "user_1", amountKobo: 50_000_000n }]);
    expect(await daily()).toMatchObject({ paydaySalaries: 0 });
  });

  it("reminds a member the day before payday, once", async () => {
    // 15 June 2026, 06:00 in Lagos. Bola's payday is tomorrow, Ada's is today.
    const at = new Date("2026-06-15T05:00:00Z");
    const daily = () =>
      createMoney(fake.services, logger, { wait: async () => {}, now: () => at }).dailyCheck();
    fake.money.paydayMembers.push(
      { id: "user_1", email: ada.email, payday: 15, expectedSalaryKobo: 50_000_000n },
      { id: "user_2", email: "b@example.com", payday: 16, expectedSalaryKobo: 40_000_000n },
    );
    await daily();
    await daily();
    const reminders = fake.emails.queued.filter((e) => e.key.startsWith("payday-reminder:"));
    expect(reminders).toMatchObject([{ memberId: "user_2", subject: "Your salary is expected tomorrow" }]);
    expect(reminders[0]?.body).toContain("₦400,000");
  });

  it("sends last month's summary on the 1st, once", async () => {
    const daily = (at: Date) =>
      createMoney(fake.services, logger, { wait: async () => {}, now: () => at }).dailyCheck();
    fake.money.monthTotals.push({
      memberId: "user_1",
      receivedKobo: 50_000_000n,
      walletsKobo: 10_000_000n,
      banksKobo: 15_000_000n,
      failed: 1,
    });
    await daily(new Date("2026-07-02T05:00:00Z"));
    expect(fake.emails.queued.filter((e) => e.key.startsWith("monthly:"))).toEqual([]);
    await daily(new Date("2026-07-01T05:00:00Z"));
    await daily(new Date("2026-07-01T05:00:00Z"));
    const summaries = fake.emails.queued.filter((e) => e.key.startsWith("monthly:"));
    expect(summaries).toMatchObject([{ memberId: "user_1", subject: "Your PaySplit summary for June 2026" }]);
    expect(summaries[0]?.body).toContain("Salary received: ₦500,000");
    expect(summaries[0]?.body).toContain("Failed transfers: 1.");
  });
});

describe("speed", () => {
  it("looking at money never waits for Clerk or the bank", async () => {
    await call("GET", "/money/summary");
    const asked = fake.calls.getMember;
    const overdue = { memberId: "user_1", reference: "ps-slow", status: "in_flight" };
    fake.money.payouts.push(overdue as (typeof fake.money.payouts)[number]);
    fake.services.payments = { ...fake.services.payments, findPayout: () => new Promise(() => {}) };
    for (const path of ["/money/summary", "/transactions", "/notifications", "/wallets", "/split-rules"])
      expect((await call("GET", path)).status).toBe(200);
    expect(fake.calls.getMember).toBe(asked);
  });
});

describe("the member's own actions", () => {
  it("Run Now has nothing to do without a salary", async () => {
    expect((await call("POST", "/split-runs")).status).toBe(409);
    await service().sendTestSalary(ada, 500_000n);
    const res = await call("POST", "/split-runs");
    expect(res.status).toBe(200);
    expect(((await res.json()) as MoneySummary).balance.amountMinor).toBe(500_000);
  });

  it("moving more than the wallet holds explains why", async () => {
    const w = await fake.services.split.createWallet("user_1", {
      name: "W",
      category: "Savings",
      targetKobo: null,
      accent: "green",
    });
    const move = { walletId: w.id, money: ngn(10), key: crypto.randomUUID() };
    const res = await call("POST", "/wallet-moves", move);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { details: [{ field: "money" }] } });
    fake.money.walletKobo = 1000n;
    expect((await call("POST", "/wallet-moves", move)).status).toBe(200);
    expect((await call("POST", "/wallet-moves", { ...move, walletId: crypto.randomUUID() })).status).toBe(
      404,
    );
  });

  it("refuses a page cursor it didn't make", async () => {
    const bad = Buffer.from("2026-01-01'; drop table x|0|1").toString("base64url");
    expect((await call("GET", `/transactions?cursor=${bad}`)).status).toBe(400);
  });

  it("makes a receipt and a statement as PDFs that nothing may cache", async () => {
    const id = crypto.randomUUID();
    const row = { id, type: "salary" as const, title: "Talent Nation", category: "Salary" };
    fake.money.rows.push({ ...row, amountKobo: 100n, status: "successful", createdAt: new Date() });
    for (const path of [`/transactions/${id}/receipt`, "/statements?from=2026-12-01&to=2026-12-10"]) {
      const res = await call("GET", path);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/pdf");
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      expect(
        Buffer.from(await res.arrayBuffer())
          .subarray(0, 5)
          .toString(),
      ).toBe("%PDF-");
    }
    expect((await call("GET", `/transactions/${crypto.randomUUID()}/receipt`)).status).toBe(404);
    // Whole days in Nigeria, the last one included.
    expect(fake.money.periods[0]).toMatchObject({
      since: new Date("2026-11-30T23:00:00Z"),
      before: new Date("2026-12-10T23:00:00Z"),
    });
  });

  it.each([
    "",
    "?from=2026-12-01",
    "?from=2026-12-10&to=2026-12-01",
    "?from=2024-01-01&to=2026-01-01",
    "?from=2026-02-30&to=2026-03-01",
    "?from=yesterday&to=today",
  ])("refuses a statement for %j", async (query) => {
    expect((await call("GET", `/statements${query}`)).status).toBe(400);
  });

  it("setup changes show in the bell and can be read", async () => {
    await call("POST", "/wallets", { name: "Trip", category: "Vacation" });
    const list = async () =>
      ((await (await call("GET", "/notifications")).json()) as { data: NotificationView[] }).data;
    const [n] = await list();
    expect(n).toMatchObject({ kind: "account", title: "Wallet created", read: false });
    expect((await call("POST", `/notifications/${n?.id}/read`)).status).toBe(204);
    expect((await list())[0]?.read).toBe(true);
  });

  it("marks everything up to the newest one seen as read", async () => {
    for (const name of ["One", "Two", "Three"])
      await call("POST", "/wallets", { name, category: "Vacation" });
    const list = async () =>
      ((await (await call("GET", "/notifications")).json()) as { data: NotificationView[] }).data;
    const second = (await list())[1];
    expect((await call("POST", "/notifications/read", { upTo: second?.id })).status).toBe(204);
    // The third came in after the member looked.
    expect((await list()).map((n) => n.read)).toEqual([true, true, false]);
    expect((await call("POST", "/notifications/read", { upTo: "everything" })).status).toBe(400);
  });
});

describe("sending money to another member", () => {
  const bola = () => {
    const m = fake.members.get("user_1");
    if (!m) throw new Error("no member");
    fake.members.set("user_2", {
      ...m,
      id: "user_2",
      firstName: "Bola",
      lastName: "Adeyemi",
      username: "bola",
      accountId: "200000002",
    });
  };
  const send = (body: object) => call("POST", "/transfers", { key: crypto.randomUUID(), ...body });
  beforeEach(() => {
    bola();
    fake.money.salaries.push({ memberId: "user_1", providerReference: "s1", amountKobo: 5_000_000n });
  });

  it("finds a verified member by username or account ID and shows their full name", async () => {
    for (const to of ["bola", "@Bola", "200000002"]) {
      const res = await call("GET", `/transfer-recipients?to=${encodeURIComponent(to)}`);
      expect(await res.json()).toEqual({ name: "Bola Adeyemi", username: "bola", accountId: "200000002" });
    }
    expect((await call("GET", "/transfer-recipients?to=nobody")).status).toBe(404);
  });

  it("won't find an unverified member or yourself", async () => {
    const m = fake.members.get("user_2");
    if (m) fake.members.set("user_2", { ...m, kycStatus: "in_progress" });
    expect((await call("GET", "/transfer-recipients?to=bola")).status).toBe(404);
    const me = fake.members.get("user_1");
    if (me) fake.members.set("user_1", { ...me, username: "ada" });
    expect(await (await call("GET", "/transfer-recipients?to=ada")).json()).toMatchObject({
      error: { message: "That's your own account." },
    });
  });

  it("sends once per key, and both members' pages reload", async () => {
    const key = crypto.randomUUID();
    expect((await send({ to: "@bola", money: ngn(20_000), key })).status).toBe(200);
    expect((await send({ to: "@bola", money: ngn(20_000), key })).status).toBe(200);
    expect(fake.money.transfers).toEqual([
      { reference: `send:user_1:${key}`, fromId: "user_1", toId: "user_2", amountKobo: 2_000_000n },
    ]);
    await fake.settle();
    expect(fake.money.published).toEqual(expect.arrayContaining(["user_1", "user_2"]));
  });

  it("refuses more than the salary account holds, more than the limit, and unknown members", async () => {
    expect((await send({ to: "bola", money: ngn(60_000) })).status).toBe(400);
    expect((await send({ to: "bola", money: ngn(1_000_001) })).status).toBe(400);
    expect((await send({ to: "nobody", money: ngn(10) })).status).toBe(404);
    expect(fake.money.transfers).toHaveLength(0);
  });
});
