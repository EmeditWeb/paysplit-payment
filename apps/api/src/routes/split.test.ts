import type { BeneficiaryView, SetupState, SplitRuleView, WalletView } from "@paysplit/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { loadEnv } from "../env.js";
import { createLogger } from "../logger.js";
import { testCardNumbers } from "../providers/test-card.js";
import { maxDestinations } from "../split.js";
import { fakeServices } from "../test-fakes.js";

const env = loadEnv({ LOG_LEVEL: "silent", NODE_ENV: "test" });
let fake: ReturnType<typeof fakeServices>;
let app: ReturnType<typeof createApp>;

const call = (method: string, path: string, body?: unknown, token: string | null = "good") =>
  app.request(`/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const json = async <T>(res: Response | Promise<Response>, status = 200) => {
  const r = await res;
  const body = await r.json();
  expect(r.status, JSON.stringify(body)).toBe(status);
  return body as T;
};
const naira = (n: number) => ({ amountMinor: n * 100, currency: "NGN" });

const verify = async (id: string) => {
  await fake.services.kyc.saveProfile(
    { id, firstName: "Ada", lastName: "Okafor", email: "a@example.com", publicMetadata: {} },
    { country: "NG", phoneNumber: "+2348031234567" },
  );
  const m = fake.members.get(id);
  if (m) fake.members.set(id, { ...m, kycStatus: "approved" });
  fake.onboarding.set(id, "setup");
};

const source = { employerName: "Talent Nation", monthlySalary: naira(850_000), payday: 28 };
const wallet = { name: "School fees", category: "Savings", target: naira(1_500_000), accent: "blue" };
const payee = { bankCode: "044", accountNumber: "0690000031", category: "Housing", narration: "Rent" };
const newWallet = (over = {}, token?: string) =>
  json<WalletView>(call("POST", "/wallets", { ...wallet, ...over }, token), 201);
const newPayee = (over = {}, token?: string) =>
  json<BeneficiaryView>(call("POST", "/beneficiaries", { ...payee, ...over }, token), 201);
const rule = (id: string, over = {}) => ({
  name: "Fees",
  destination: { type: "wallet", id },
  allocation: { money: naira(30_000) },
  priority: 3,
  ...over,
});

beforeEach(async () => {
  fake = fakeServices();
  app = createApp({ env, logger: createLogger("silent"), services: fake.services });
  await verify("user_1");
  await verify("user_2");
});

const endpoints: [string, string][] = [
  ["GET", "/setup"],
  ["PUT", "/setup/salary-source"],
  ["GET", "/wallets"],
  ["POST", "/wallets"],
  ["PUT", `/wallets/${crypto.randomUUID()}`],
  ["GET", "/banks"],
  ["POST", "/beneficiaries/resolve"],
  ["GET", "/beneficiaries"],
  ["POST", "/beneficiaries"],
  ["PUT", `/beneficiaries/${crypto.randomUUID()}`],
  ["GET", "/split-rules"],
  ["POST", "/split-rules"],
  ["PATCH", `/split-rules/${crypto.randomUUID()}`],
  ["DELETE", `/split-rules/${crypto.randomUUID()}`],
];
const cardEndpoints: [string, string][] = [
  ["POST", "/card"],
  ["GET", "/card/number"],
];

describe("who gets in", () => {
  const unverify = () => {
    const m = fake.members.get("user_1");
    if (m) fake.members.set("user_1", { ...m, kycStatus: "pending_review" });
    fake.onboarding.set("user_1", "kyc");
  };

  it.each([...endpoints, ...cardEndpoints])("%s %s needs a session", async (method, path) => {
    expect((await call(method, path, undefined, null)).status).toBe(401);
  });

  it.each(cardEndpoints)("%s %s also needs an approved identity", async (method, path) => {
    unverify();
    expect((await call(method, path)).status).toBe(403);
  });

  it("lets a brand new member set everything up, but keeps the rule a draft until they are verified", async () => {
    fake.members.delete("user_1");
    fake.onboarding.delete("user_1");
    await json(call("PUT", "/setup/salary-source", source));
    const w = await newWallet();
    await newPayee();
    const r = await json<SplitRuleView>(call("POST", "/split-rules", rule(w.id, { status: "active" })), 201);
    expect(r.status).toBe("draft");
    expect((await call("PATCH", `/split-rules/${r.id}`, { status: "active" })).status).toBe(403);
    expect((await call("PATCH", `/split-rules/${r.id}`, { name: "School" })).status).toBe(200);
    // Setup is complete, and money is still locked.
    expect((await json<SetupState>(call("GET", "/setup"))).nextStep).toBe("complete");
    expect(fake.onboarding.get("user_1")).toBeUndefined();
    for (const [path, sent] of [
      ["/split-runs", undefined],
      ["/test-salaries", { money: naira(1000) }],
      ["/wallet-moves", { walletId: w.id, money: naira(1), key: crypto.randomUUID() }],
    ] as const)
      expect((await call("POST", path, sent)).status).toBe(403);

    await verify("user_1");
    expect((await json<{ data: SplitRuleView[] }>(call("GET", "/split-rules"))).data[0]?.status).toBe(
      "active",
    );
    await json(call("GET", "/setup"));
    expect(fake.onboarding.get("user_1")).toBe("verified");
  });
});

describe("setup", () => {
  it("walks through every part, then unlocks the member", async () => {
    const step = async () => (await json<SetupState>(call("GET", "/setup"))).nextStep;
    expect(await step()).toBe("income");
    const saved = await json<SetupState>(call("PUT", "/setup/salary-source", source));
    expect(saved).toMatchObject({ nextStep: "wallet", salarySource: source });
    const w = await newWallet();
    expect(await step()).toBe("recipient");
    await newPayee();
    expect(await step()).toBe("rule");
    expect(fake.onboarding.get("user_1")).toBe("setup");
    await json(call("POST", "/split-rules", rule(w.id)), 201);
    expect(fake.onboarding.get("user_1")).toBe("verified");
    expect(await step()).toBe("complete");
    expect(fake.onboarding.get("user_2")).toBe("setup");
  });

  it("does not unlock on a rule alone", async () => {
    const w = await newWallet();
    await json(call("POST", "/split-rules", rule(w.id)), 201);
    expect(fake.onboarding.get("user_1")).toBe("setup");
  });

  it("unlocks on the next visit if Clerk was down at the last step", async () => {
    await json(call("PUT", "/setup/salary-source", source));
    const w = await newWallet();
    await newPayee();
    const real = fake.services.setOnboarding;
    fake.services.setOnboarding = async () => {
      throw new Error("clerk down");
    };
    expect((await call("POST", "/split-rules", rule(w.id))).status).toBe(500);
    fake.services.setOnboarding = real;
    expect((await json<SetupState>(call("GET", "/setup"))).nextStep).toBe("complete");
    expect(fake.onboarding.get("user_1")).toBe("verified");
  });

  it.each([
    [{ payday: 32 }, "payday"],
    [{ payday: 1.5 }, "payday"],
    [{ employerName: "  " }, "employerName"],
    [{ monthlySalary: naira(0) }, "monthlySalary.amountMinor"],
    [{ monthlySalary: { amountMinor: 10.5, currency: "NGN" } }, "monthlySalary.amountMinor"],
    [{ monthlySalary: { amountMinor: 100, currency: "USD" } }, "monthlySalary.currency"],
  ])("refuses %j and names the field", async (bad, field) => {
    const body = await json<{ error: { code: string; details: { field: string }[] } }>(
      call("PUT", "/setup/salary-source", { ...source, ...bad }),
      400,
    );
    expect(body.error.code).toBe("VALIDATION_FAILED");
    expect(body.error.details.map((d) => d.field)).toContain(field);
  });
});

describe("wallets", () => {
  it("starts empty, with or without a target", async () => {
    expect(await newWallet()).toMatchObject({ ...wallet, balance: naira(0) });
    expect((await newWallet({ target: null })).target).toBeNull();
  });

  it("can be edited by its owner only", async () => {
    const w = await newWallet();
    const edit = { ...wallet, name: "Fees 2027", target: null };
    expect((await call("PUT", `/wallets/${w.id}`, edit, "other")).status).toBe(404);
    expect(await json(call("PUT", `/wallets/${w.id}`, edit))).toMatchObject({
      name: "Fees 2027",
      target: null,
    });
    expect(await json(call("GET", "/wallets", undefined, "other"))).toEqual({ data: [], nextCursor: null });
  });

  it("refuses an unknown category and a malformed id", async () => {
    expect((await call("POST", "/wallets", { ...wallet, category: "Gambling" })).status).toBe(400);
    expect((await call("PUT", "/wallets/1", wallet)).status).toBe(400);
  });

  it("stops at the limit", async () => {
    for (let i = 0; i < maxDestinations; i++) {
      fake.counts.clear();
      await newWallet({ name: `W${i}` });
    }
    fake.counts.clear();
    expect((await call("POST", "/wallets", wallet)).status).toBe(409);
  });
});

describe("beneficiaries", () => {
  it("takes the name from the bank, not from the request", async () => {
    const b = await newPayee({ name: "Someone Else", resolvedAccountName: "Someone Else" });
    expect(b).toMatchObject({ name: "SIMULATED PAYEE 0031", bankName: "Access Bank", narration: "Rent" });
  });

  it("shows the account name before anything is saved", async () => {
    const found = await json<{ accountName: string; lookupToken: string }>(
      call("POST", "/beneficiaries/resolve", payee),
    );
    expect(found).toMatchObject({ accountName: "SIMULATED PAYEE 0031", bankName: "Access Bank" });
    expect(await json(call("GET", "/beneficiaries"))).toMatchObject({ data: [] });

    // Saving with the token doesn't look the account up again; a token that was changed is ignored.
    let lookups = 0;
    const resolve = fake.services.banks.resolveAccount;
    fake.services.banks = {
      ...fake.services.banks,
      resolveAccount: async (input) => {
        lookups++;
        return resolve(input);
      },
    };
    const forged = `${Buffer.from(JSON.stringify({ n: "SOMEONE ELSE", e: Date.now() + 60_000 })).toString("base64url")}.${found.lookupToken.split(".")[1]}`;
    expect(await json(call("POST", "/beneficiaries", { ...payee, lookupToken: forged }), 201)).toMatchObject({
      name: "SIMULATED PAYEE 0031",
    });
    expect(lookups).toBe(1);
    const [saved] = (await json<{ data: { id: string }[] }>(call("GET", "/beneficiaries"))).data;
    expect(
      await json(call("PUT", `/beneficiaries/${saved?.id}`, { ...payee, lookupToken: found.lookupToken })),
    ).toMatchObject({ name: "SIMULATED PAYEE 0031" });
    expect(lookups).toBe(1);
  });

  it("refuses unknown banks, unknown accounts and bad numbers", async () => {
    expect((await call("POST", "/beneficiaries", { ...payee, bankCode: "999" })).status).toBe(400);
    expect((await call("POST", "/beneficiaries", { ...payee, accountNumber: "123" })).status).toBe(400);
    fake.services.banks = { ...fake.services.banks, resolveAccount: async () => null };
    const body = await json<{ error: { details: { field: string }[] } }>(
      call("POST", "/beneficiaries", payee),
      400,
    );
    expect(body.error.details[0]?.field).toBe("accountNumber");
  });

  it("saves an account once per member", async () => {
    const b = await newPayee();
    expect((await call("POST", "/beneficiaries", payee)).status).toBe(409);
    await newPayee({}, "other");
    // Editing it without changing the account is not a duplicate.
    expect(
      await json(call("PUT", `/beneficiaries/${b.id}`, { ...payee, narration: "House rent" })),
    ).toMatchObject({ narration: "House rent" });
  });

  it("looks the name up again when the account changes, for the owner only", async () => {
    const b = await newPayee();
    const edit = { ...payee, accountNumber: "0690000032" };
    expect((await call("PUT", `/beneficiaries/${b.id}`, edit, "other")).status).toBe(404);
    expect(await json(call("PUT", `/beneficiaries/${b.id}`, edit))).toMatchObject({
      name: "SIMULATED PAYEE 0032",
    });
  });

  it("tells apart banks that share a name", async () => {
    fake.services.banks = {
      ...fake.services.banks,
      listBanks: async () => [
        { code: "2", name: "Unity" },
        { code: "1", name: "Unity" },
        { code: "3", name: "Access" },
      ],
    };
    const { data } = await json<{ data: { name: string }[] }>(call("GET", "/banks"));
    expect(data.map((b) => b.name)).toEqual(["Access", "Unity (1)", "Unity (2)"]);
  });
});

describe("split rules", () => {
  it("saves a fixed amount or a percentage, and lists rules in running order", async () => {
    const w = await newWallet();
    const b = await newPayee();
    await json(call("POST", "/split-rules", rule(w.id)), 201);
    await json(
      call(
        "POST",
        "/split-rules",
        rule(b.id, {
          destination: { type: "beneficiary", id: b.id },
          allocation: { basisPoints: 2500 },
          priority: 1,
        }),
      ),
      201,
    );
    const { data } = await json<{ data: SplitRuleView[] }>(call("GET", "/split-rules"));
    expect(data).toMatchObject([
      {
        destination: { type: "beneficiary", name: "SIMULATED PAYEE 0031" },
        allocation: { basisPoints: 2500 },
      },
      {
        destination: { type: "wallet", name: "School fees" },
        allocation: { money: naira(30_000) },
        status: "active",
      },
    ]);
  });

  it("refuses someone else's wallet or beneficiary", async () => {
    const w = await newWallet({}, "other");
    const b = await newPayee({}, "other");
    expect((await call("POST", "/split-rules", rule(w.id))).status).toBe(400);
    expect(
      (await call("POST", "/split-rules", rule(b.id, { destination: { type: "beneficiary", id: b.id } })))
        .status,
    ).toBe(400);
  });

  it("allows one rule per destination", async () => {
    const w = await newWallet();
    await json(call("POST", "/split-rules", rule(w.id)), 201);
    expect((await call("POST", "/split-rules", rule(w.id))).status).toBe(409);
  });

  it.each([
    { allocation: { basisPoints: 10_001 } },
    { allocation: { basisPoints: 0 } },
    { allocation: { money: naira(-1) } },
    { allocation: { money: naira(5), basisPoints: 100 } },
    { allocation: {} },
    { priority: 0 },
    { priority: 11 },
    { status: "paused" },
  ])("refuses %j", async (bad) => {
    const w = await newWallet();
    expect((await call("POST", "/split-rules", rule(w.id, bad))).status).toBe(400);
  });

  it("needs at least ₦100 for a bank transfer, when saved and when changed, but not for a wallet", async () => {
    const b = await newPayee();
    const toBank = (n: number) =>
      rule(b.id, { destination: { type: "beneficiary", id: b.id }, allocation: { money: naira(n) } });
    const refused = await call("POST", "/split-rules", toBank(99));
    expect(refused.status).toBe(400);
    expect(JSON.stringify(await refused.json())).toContain("Bank transfers start at ₦100.");
    const saved = await json<SplitRuleView>(call("POST", "/split-rules", toBank(100)), 201);
    const path = `/split-rules/${saved.id}`;
    expect((await call("PATCH", path, { allocation: { money: naira(10) } })).status).toBe(400);
    expect((await call("PATCH", path, { status: "paused" })).status).toBe(200);
    const w = await newWallet();
    await json(call("POST", "/split-rules", rule(w.id, { allocation: { money: naira(10) } })), 201);
  });

  it("can be paused, changed and deleted by its owner only", async () => {
    const w = await newWallet();
    const r = await json<SplitRuleView>(call("POST", "/split-rules", rule(w.id)), 201);
    const path = `/split-rules/${r.id}`;
    expect((await call("PATCH", path, { status: "paused" }, "other")).status).toBe(404);
    expect((await call("DELETE", path, undefined, "other")).status).toBe(404);
    expect((await call("PATCH", path, {})).status).toBe(400);
    expect(await json(call("PATCH", path, { status: "paused" }))).toMatchObject({
      status: "paused",
      allocation: { money: naira(30_000) },
    });
    // Switching from a fixed amount to a percentage leaves exactly one of the two.
    expect(
      (await json<SplitRuleView>(call("PATCH", path, { allocation: { basisPoints: 500 } }))).allocation,
    ).toEqual({
      basisPoints: 500,
    });
    expect((await call("DELETE", path)).status).toBe(204);
    expect((await call("DELETE", path)).status).toBe(404);
  });

  it("keeps a rule that has run", async () => {
    const w = await newWallet();
    const r = await json<SplitRuleView>(call("POST", "/split-rules", rule(w.id)), 201);
    fake.usedRules.add(r.id);
    expect((await call("DELETE", `/split-rules/${r.id}`)).status).toBe(409);
  });
});

describe("card", () => {
  it("issues one test Mastercard and shows the full number only on request", async () => {
    expect((await call("GET", "/card/number")).status).toBe(404);
    const res = await call("POST", "/card");
    const text = await res.text();
    expect(testCardNumbers.some((n) => text.includes(n))).toBe(false);
    const card = JSON.parse(text);
    expect(card).toMatchObject({ brand: "mastercard", cardholderName: "Ada Okafor", test: true });
    expect(await json(call("POST", "/card"))).toEqual(card);
    expect(fake.cards.size).toBe(1);

    const reveal = await call("GET", "/card/number");
    expect(reveal.headers.get("Cache-Control")).toBe("no-store");
    const { number } = (await reveal.json()) as { number: string };
    expect(testCardNumbers).toContain(number);
    expect(number.endsWith(card.last4)).toBe(true);
    expect(JSON.stringify([...fake.cards.values()])).not.toContain(number);
  });
});
