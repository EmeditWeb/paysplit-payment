import type { TransactionView } from "@paysplit/contracts";
import { createDb, type Db, sql } from "@paysplit/db";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { createAccountStore } from "./account-store.js";
import { createAdminStore } from "./admin-store.js";
import { createApp } from "./app.js";
import { createEmailStore } from "./email.js";
import { loadEnv } from "./env.js";
import { createKycStore } from "./kyc-store.js";
import { createRequestCounter } from "./limits.js";
import { createLogger } from "./logger.js";
import { createMoneyStore } from "./money-store.js";
import { createPaymentPinStore } from "./payment-pin-store.js";
import { createSplitStore } from "./split-store.js";
import { createStaffNotificationStore } from "./staff-notification-store.js";
import { fakeServices, liveReading, testIds } from "./test-fakes.js";
import { codeAt, stepAt } from "./totp.js";
import { createTwoFactorStore } from "./two-factor-store.js";

const url = process.env.DATABASE_URL;
const undo = new Error("undo");
const hash = "a-webhook-secret-for-tests";
const ngn = (naira: number) => ({ amountMinor: naira * 100, currency: "NGN" });

/**
 * A new member's whole first day, through the real API and the real database: sign up, get verified, set up rules,
 * get paid, see the split and download the receipt. Only the outside companies are played by stand-ins. Everything
 * is rolled back. Skipped when DATABASE_URL is not set.
 */
// A long walk through the real API, with hundreds of database round trips, so it gets a generous time limit.
describe.skipIf(!url)("from sign-up to receipt", { timeout: 240_000 }, () => {
  const rolledBack = (work: (tx: Db) => Promise<void>) =>
    createDb(url as string)
      .transaction(async (t) => {
        await work(t as unknown as Db);
        await t.execute(sql`set constraints all immediate`);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });

  /** The real app on the real stores. The token is the key in `ids`; only "staff" is staff. */
  function realApi(tx: Db, ids: Record<string, string>) {
    const fake = fakeServices();
    const services = {
      ...fake.services,
      verifySession: async (token: string) => {
        const userId = ids[token.split("-")[0] as string];
        return userId ? { id: `sess_${token}_${userId}`, userId, passwordMinutesAgo: 1 } : null;
      },
      getMember: async (id: string) => ({
        id,
        firstName: "Ada",
        lastName: "Okafor",
        email: `${id}@example.com`,
        publicMetadata: {
          role: id === ids.staff ? "admin" : "customer",
          onboarding: fake.onboarding.get(id) ?? "kyc",
        },
      }),
      countRequest: createRequestCounter(tx),
      accounts: createAccountStore(tx),
      twoFactor: createTwoFactorStore(tx),
      paymentPins: createPaymentPinStore(tx),
      staffNotifications: createStaffNotificationStore(tx),
      admin: createAdminStore(tx),
      kyc: createKycStore(tx),
      split: createSplitStore(tx),
      money: createMoneyStore(tx),
      email: createEmailStore(tx),
    };
    const app = createApp({
      env: loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test", FLUTTERWAVE_WEBHOOK_HASH: hash }),
      logger: createLogger("silent"),
      services,
    });
    return { app, services, fake };
  }

  it("works in one go", async () => {
    await rolledBack(async (tx) => {
      const stamp = crypto.randomUUID().replaceAll("-", "");
      const ids: Record<string, string> = {
        member: `user_M${stamp}`,
        stranger: `user_S${stamp}`,
        staff: `user_A${stamp}`,
      };
      const { app, services, fake } = realApi(tx, ids);
      const send = (who: string, method: string, path: string, body?: unknown) =>
        app.request(`/v1${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${who}`,
            ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
          },
          ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
        });
      // biome-ignore lint/suspicious/noExplicitAny: each answer is checked against what the step expects
      const did = async (method: string, path: string, body?: unknown, status = 200): Promise<any> => {
        const res = await send("member", method, path, body);
        const text = await res.text();
        expect([path, res.status, text.slice(0, 200)]).toEqual([path, status, text.slice(0, 200)]);
        return JSON.parse(text);
      };
      const webhook = (event: string, id: string, reference = "") =>
        app.request("/v1/webhooks/flutterwave", {
          method: "POST",
          headers: { "Content-Type": "application/json", "verif-hash": hash },
          body: JSON.stringify({ event, data: { id, reference } }),
        });

      // Signs up, has a look around and saves a first rule. Money stays locked until the identity check is done.
      expect(await did("GET", "/me")).toMatchObject({ onboarding: "kyc", role: "customer" });
      expect(await did("GET", "/money/summary")).toMatchObject({ balance: ngn(0), latest: null });
      const rule = (name: string, type: string, id: string, allocation: object, priority: number) =>
        did("POST", "/split-rules", { name, destination: { type, id }, allocation, priority }, 201);
      const wallet = await did("POST", "/wallets", { name: "Rainy day", category: "Emergency" }, 201);
      expect(await rule("Save", "wallet", wallet.id, { basisPoints: 2000 }, 1)).toMatchObject({
        status: "draft",
      });
      expect((await send("member", "POST", "/split-runs")).status).toBe(403);
      expect((await send("member", "POST", "/test-salaries", { money: ngn(1000) })).status).toBe(403);

      // Gets verified: phone, BVN, then a live face check.
      await did("PUT", "/kyc/profile", { country: "NG", phoneNumber: "0803 123 4567" });
      expect(await did("POST", "/kyc/identity", { method: "bvn", number: testIds.bvn })).toMatchObject({
        nextStep: "selfie",
      });
      const { prompts } = await did("POST", "/kyc/liveness/challenge");
      const frames = new FormData();
      const photo = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#c08060" } })
        .jpeg()
        .toBuffer();
      for (const { key } of prompts) {
        fake.readings.push(liveReading({ smiling: key === "smile", mouthOpen: key === "mouth_open" }));
        frames.append("frame", new File([new Uint8Array(photo)], "f.jpg", { type: "image/jpeg" }));
      }
      const verified = await did("POST", "/kyc/liveness", frames);
      expect(verified.status).toBe("approved");
      expect(verified.salaryAccount.accountNumber).toMatch(/^\d{10}$/);

      // The draft is on now. Finishes setup: where the salary comes from, a beneficiary and a rule for it.
      expect(await did("GET", "/split-rules")).toMatchObject({ data: [{ name: "Save", status: "active" }] });
      await did("PUT", "/setup/salary-source", {
        employerName: "Acme",
        monthlySalary: ngn(850_000),
        payday: 25,
      });
      const account = { bankCode: "044", accountNumber: "0690000002" };
      expect(await did("POST", "/beneficiaries/resolve", account)).toMatchObject({ bankName: "Access Bank" });
      const payee = await did("POST", "/beneficiaries", { ...account, category: "Housing" }, 201);
      await rule("Rent", "beneficiary", payee.id, { money: ngn(100_000) }, 2);
      expect(await did("GET", "/setup")).toMatchObject({ nextStep: "complete" });

      // The salary arrives. The provider says so three times; it must count once.
      const reference = `ps-acct-${ids.member}`;
      await services.payments.startTestPayIn?.({ reference, email: "", amountKobo: 85_000_000n });
      const payIn = await services.payments.findPayIn({ reference });
      for (let i = 0; i < 3; i++)
        expect((await webhook("charge.completed", payIn?.providerReference ?? "")).status).toBe(200);
      expect(await did("GET", "/money/summary")).toMatchObject({
        received: ngn(850_000),
        balance: ngn(580_000),
        latest: { salary: ngn(850_000), allocated: ngn(270_000), remaining: ngn(580_000) },
      });

      // The wallet was paid at once. The bank transfer is on its way until the bank confirms it.
      const list = async () => ((await did("GET", "/transactions")) as { data: TransactionView[] }).data;
      const statusOf = async (type: string) => (await list()).find((t) => t.type === type)?.status;
      expect([await statusOf("wallet"), await statusOf("beneficiary")]).toEqual(["successful", "pending"]);
      const { rows } = await tx.execute<{ ref: string }>(sql`
        select i.transfer_reference as ref from split_items i join split_runs r on r.id = i.run_id
        where r.member_id = ${ids.member} and i.transfer_reference is not null`);
      for (let i = 0; i < 2; i++)
        expect((await webhook("transfer.completed", `t${stamp}`, rows[0]?.ref)).status).toBe(200);
      expect(await statusOf("beneficiary")).toBe("successful");
      expect(await did("GET", "/wallets")).toMatchObject({ data: [{ balance: ngn(170_000) }] });

      // Downloads the receipt and a statement. Someone else can't.
      const paid = (await list()).find((t) => t.type === "beneficiary");
      const day = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
      for (const path of [`/transactions/${paid?.id}/receipt`, `/statements?from=${day}&to=${day}`]) {
        const file = await send("member", "GET", path);
        expect([file.status, file.headers.get("Content-Type")]).toEqual([200, "application/pdf"]);
        expect(Buffer.from(await file.arrayBuffer()).toString("latin1", 0, 5)).toBe("%PDF-");
      }
      expect((await send("stranger", "GET", `/transactions/${paid?.id}/receipt`)).status).toBe(404);

      // Was told about it, and staff see the same figures.
      expect((await did("GET", "/notifications")).data.length).toBeGreaterThanOrEqual(2);
      expect((await send("member", "GET", "/admin/summary")).status).toBe(403);
      const seen = await (await send("staff", "GET", `/admin/members/${ids.member}`)).json();
      expect(seen).toMatchObject({
        member: { kycStatus: "approved", salaryReceived: ngn(850_000) },
        wallets: [{ balance: ngn(170_000) }],
        beneficiaries: [{ lastFour: "0002" }],
      });
      expect(await services.money.brokenAccounts()).toEqual([]);
    });
  });

  it("keeps members apart, treats input as text, and gives nobody a role", async () => {
    await rolledBack(async (tx) => {
      const stamp = crypto.randomUUID().replaceAll("-", "");
      const ids: Record<string, string> = { owner: `user_O${stamp}`, stranger: `user_S${stamp}` };
      const { app, services } = realApi(tx, ids);
      const send = (who: string, method: string, path: string, body?: unknown) =>
        app.request(`/v1${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${who}`,
            "Content-Type": "application/json",
            "X-Payment-Pin": "2580",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      for (const who of ["owner", "stranger"]) await send(who, "GET", "/me");
      // The stranger has a payment PIN, so only ownership stands between them and the owner's wallet.
      expect((await send("stranger", "PUT", "/payment-pin", { pin: "2580" })).status).toBe(204);
      // Both are verified, so only ownership stands between them.
      await tx.execute(
        sql`update members set kyc_status = 'approved' where id in (${ids.owner}, ${ids.stranger})`,
      );
      // Like any verified member, the owner has a salary account, so their salary can arrive.
      await services.kyc.provisionAccount(ids.owner as string, services.payments.name, async () => ({
        accountNumber: "9900000000",
        bankName: "Test Bank",
        accountName: "Owner",
        providerReference: `order-${ids.owner}`,
      }));

      // A name that is an attack is stored as the text it is, and the tables are still there.
      const attack = "'); drop table members; --";
      const created = await send("owner", "POST", "/wallets", { name: attack, category: "Savings" });
      const wallet = (await created.json()) as { id: string; name: string };
      expect([created.status, wallet.name]).toEqual([201, attack]);
      const account = { bankCode: "044", accountNumber: "0690000031", category: "Housing" };
      const payee = (await (await send("owner", "POST", "/beneficiaries", account)).json()) as { id: string };
      const rule = {
        name: "Save",
        destination: { type: "wallet", id: wallet.id },
        allocation: { basisPoints: 1000 },
        priority: 1,
      };
      const made = (await (await send("owner", "POST", "/split-rules", rule)).json()) as { id: string };
      await services.payments.startTestPayIn?.({
        reference: `ps-acct-${ids.owner}`,
        email: "",
        amountKobo: 1_000_000n,
      });
      const payIn = await services.payments.findPayIn({ reference: `ps-acct-${ids.owner}` });
      await app.request("/v1/webhooks/flutterwave", {
        method: "POST",
        headers: { "Content-Type": "application/json", "verif-hash": hash },
        body: JSON.stringify({ event: "charge.completed", data: { id: payIn?.providerReference } }),
      });
      const search = async (who: string, q: string) =>
        (
          (await (await send(who, "GET", `/transactions?search=${encodeURIComponent(q)}`)).json()) as {
            data: { id: string }[];
          }
        ).data;
      expect((await search("owner", "")).length).toBe(2);
      for (const q of ["' or '1'='1", "%", "x' union select id from members --"])
        expect(await search("owner", q)).toEqual([]);

      // The stranger puts the owner's ids in every address that takes one.
      const paid = (await search("owner", ""))[0]?.id;
      const attempts: [string, string, unknown?][] = [
        ["GET", `/transactions/${paid}`],
        ["GET", `/transactions/${paid}/receipt`],
        ["PUT", `/wallets/${wallet.id}`, { name: "Mine now", category: "Savings" }],
        ["PUT", `/beneficiaries/${payee.id}`, account],
        ["PATCH", `/split-rules/${made.id}`, { status: "paused" }],
        ["DELETE", `/split-rules/${made.id}`],
        ["POST", "/split-rules", rule],
        [
          "POST",
          "/wallet-moves",
          { walletId: wallet.id, money: { amountMinor: 100, currency: "NGN" }, key: crypto.randomUUID() },
        ],
      ];
      for (const [method, path, body] of attempts) {
        const { status } = await send("stranger", method, path, body);
        expect([method, path, status]).toEqual([method, path, path === "/split-rules" ? 400 : 404]);
      }
      for (const list of ["/wallets", "/beneficiaries", "/split-rules", "/transactions", "/notifications"])
        expect((await (await send("stranger", "GET", list)).json()) as object).toMatchObject({ data: [] });
      expect(await (await send("owner", "GET", "/wallets")).json()).toMatchObject({
        data: [{ name: attack, balance: ngn(1_000) }],
      });

      // Asking to be an admin, in any way a browser can, changes nothing.
      const role = { role: "admin", publicMetadata: { role: "admin" }, onboarding: "verified" };
      await send("stranger", "PATCH", "/me/notification-preferences", { salary: true, ...role });
      await send("stranger", "PUT", "/me/username", { username: `s${stamp.slice(0, 8)}`, ...role });
      expect(await (await send("stranger", "GET", "/me")).json()).toMatchObject({ role: "customer" });
      for (const path of ["summary", "members", `members/${ids.owner}`, "salaries", "audit-log", "realtime"])
        expect((await send("stranger", "GET", `/admin/${path}`)).status).toBe(403);
      expect(
        (
          await send("stranger", "POST", `/admin/members/${ids.stranger}/kyc-decision`, {
            decision: "approve",
          })
        ).status,
      ).toBe(403);
    });
  });

  it("two-factor holds every new sign-in at the door until it gives a code", async () => {
    await rolledBack(async (tx) => {
      const stamp = crypto.randomUUID().replaceAll("-", "");
      const { app } = realApi(tx, { member: `user_M${stamp}`, stranger: `user_S${stamp}` });
      const send = (who: string, method: string, path: string, body?: unknown) =>
        app.request(`/v1${path}`, {
          method,
          headers: { Authorization: `Bearer ${who}`, "Content-Type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      const verify = async (who: string, method: string, code: string | undefined) =>
        (await send(who, "POST", "/two-factor/verify", { method, code })).status;
      const start = async () =>
        ((await (await send("member", "POST", "/two-factor/setup")).json()) as { setupKey: string }).setupKey;

      const abandoned = await start();
      const setupKey = await start();
      expect(setupKey).not.toBe(abandoned);
      const key = setupKey.replaceAll(" ", "");
      const now = stepAt(new Date());
      const on = await send("member", "POST", "/two-factor/confirm", { code: codeAt(key, now - 1) });
      const { codes } = (await on.json()) as { codes: string[] };
      expect([on.status, codes.length]).toEqual([200, 8]);
      expect((await send("member", "POST", "/two-factor/setup")).status).toBe(409);

      expect((await send("member", "GET", "/me")).status).toBe(200);
      expect((await send("member-phone", "GET", "/me")).status).toBe(403);
      expect((await send("stranger", "GET", "/me")).status).toBe(200);
      expect(await verify("member-phone", "totp", codeAt(key, now))).toBe(204);
      expect((await send("member-phone", "GET", "/me")).status).toBe(200);
      expect(await verify("member-laptop", "totp", codeAt(key, now))).toBe(400);

      expect(await verify("member-laptop", "backup_code", codes[0])).toBe(204);
      expect(await verify("member-tablet", "backup_code", codes[0])).toBe(400);
      const renew = { method: "backup_code", code: codes[1] };
      expect((await send("member", "POST", "/two-factor/backup-codes", renew)).status).toBe(200);
      expect(await verify("member-tablet", "backup_code", codes[2])).toBe(400);

      // Nothing readable is stored.
      const { rows } = await tx.execute<{ all: string }>(sql`
        select (select row_to_json(t)::text from two_factor t where member_id = ${`user_M${stamp}`}) ||
          (select json_agg(b)::text from two_factor_backup_codes b where member_id = ${`user_M${stamp}`}) as all`);
      for (const secret of [key, ...codes]) expect(rows[0]?.all).not.toContain(secret);
    });
  });

  it("the limit counter counts, and starts over when its time is up", async () => {
    await rolledBack(async (tx) => {
      const count = createRequestCounter(tx);
      const key = `test:${crypto.randomUUID()}`;
      expect([await count(key, 60), await count(key, 60)]).toEqual([
        { count: 1, secondsLeft: 60 },
        { count: 2, secondsLeft: 60 },
      ]);
      expect((await count(key, 0)).count).toBe(1);
    });
  });
});
