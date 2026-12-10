import { describe, expect, it, vi } from "vitest";
import { createFlutterwave } from "./flutterwave.js";

const reply = (status: number, body: unknown) =>
  vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify(body), { status }),
  );
const account = { bankCode: "044", accountNumber: "0690000031" };

describe("Flutterwave bank directory", () => {
  it("lists banks and keeps the list for an hour", async () => {
    let now = 0;
    const http = reply(200, { status: "success", data: [{ id: 1, code: "044", name: " Access Bank " }] });
    const flw = createFlutterwave({ secretKey: "k", fetch: http, now: () => now });
    expect(await flw.listBanks()).toEqual([{ code: "044", name: "Access Bank" }]);
    await flw.listBanks();
    expect(http).toHaveBeenCalledTimes(1);
    now = 60 * 60 * 1000;
    await flw.listBanks();
    expect(http).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed list", async () => {
    const flw = createFlutterwave({ secretKey: "k", fetch: reply(502, {}) });
    await expect(flw.listBanks()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("returns the name on an account", async () => {
    const http = reply(200, { status: "success", data: { account_name: "Forrest Green" } });
    expect(await createFlutterwave({ secretKey: "k", fetch: http }).resolveAccount(account)).toEqual({
      accountName: "Forrest Green",
    });
    expect(JSON.parse(String(http.mock.calls[0]?.[1]?.body))).toEqual({
      account_bank: "044",
      account_number: "0690000031",
    });
  });

  it("tells a missing account apart from a provider problem", async () => {
    const missing = createFlutterwave({ secretKey: "k", fetch: reply(400, { message: "invalid account" }) });
    expect(await missing.resolveAccount(account)).toBeNull();
    for (const status of [401, 429, 500]) {
      const down = createFlutterwave({ secretKey: "k", fetch: reply(status, {}) });
      await expect(down.resolveAccount(account)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    }
  });
});

describe("Flutterwave pay-ins and payouts", () => {
  const secretKey = "FLWSECK_TEST-x";
  const send = {
    reference: "ps-1",
    bankCode: "044",
    accountNumber: "0690000031",
    amountKobo: 250_050n,
    narration: "Rent",
  };
  const sent = (http: ReturnType<typeof reply>) => JSON.parse(String(http.mock.calls[0]?.[1]?.body));
  const using = (status: number, body: unknown) =>
    createFlutterwave({ secretKey, fetch: reply(status, body) });

  it("reads a confirmed payment in kobo", async () => {
    const data = {
      id: 77,
      tx_ref: "ps-acct-user_1",
      amount: 5000.55,
      currency: "NGN",
      status: "successful",
      created_at: "2026-12-10T10:00:00.000Z",
      meta: { originatorname: "Talent Nation" },
    };
    expect(await using(200, { data }).findPayIn({ id: "77" })).toEqual({
      reference: "ps-acct-user_1",
      providerReference: "77",
      amountKobo: 500_055n,
      senderName: "Talent Nation",
      receivedAt: new Date("2026-12-10T10:00:00.000Z"),
    });
    for (const wrong of [{ status: "failed" }, { status: "pending" }, { currency: "USD" }])
      expect(await using(200, { data: { ...data, ...wrong } }).findPayIn({ id: "77" })).toBeNull();
  });

  it("lists payments from every page, leaving out any that aren't naira", async () => {
    const row = { id: 1, tx_ref: "ps-acct-user_1", amount: 10, currency: "NGN", status: "successful" };
    const http = vi.fn(async (url: string | URL | Request) => {
      const second = String(url).endsWith("page=2");
      const data = second ? [{ ...row, id: 3 }] : [row, { ...row, id: 2, currency: "USD" }];
      return new Response(JSON.stringify({ data, meta: { page_info: { total_pages: 2 } } }));
    });
    const flw = createFlutterwave({ secretKey, fetch: http, now: () => Date.parse("2026-12-10T12:00:00Z") });
    const found = await flw.listPayIns(new Date("2026-12-07T12:00:00Z"));
    expect(found.map((p) => p.providerReference)).toEqual(["1", "3"]);
    expect(String(http.mock.calls[0]?.[0])).toContain("from=2026-12-07&to=2026-12-11&status=successful");
  });

  it("sends only payouts through the fixed address, and leaves one open when it can't be reached", async () => {
    const direct = reply(200, { data: [] });
    const fixed = reply(200, { data: { id: 7, status: "NEW" } });
    const flw = createFlutterwave({ secretKey, fetch: direct, payoutFetch: fixed });
    await flw.sendPayout(send);
    await flw.findPayout("ps-1");
    expect(fixed).toHaveBeenCalledTimes(1);
    expect(direct).toHaveBeenCalledTimes(1);

    const down = vi.fn(async () => {
      throw new TypeError("proxy refused");
    });
    const stuck = createFlutterwave({ secretKey, fetch: direct, payoutFetch: down });
    await expect(stuck.sendPayout(send)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(direct).toHaveBeenCalledTimes(1);
  });

  it("tells no payment apart from a provider problem", async () => {
    expect(await using(400, {}).findPayIn({ reference: "x" })).toBeNull();
    await expect(using(500, {}).findPayIn({ reference: "x" })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("marks test payouts as tests, and never does so with a live key", async () => {
    const test = reply(200, { data: { id: 5, status: "NEW" } });
    const flw = createFlutterwave({ secretKey, fetch: test });
    expect(await flw.sendPayout(send)).toMatchObject({
      reference: "ps-1",
      status: "in_flight",
      providerTransferId: "5",
    });
    expect(sent(test)).toMatchObject({ amount: 2500.5, reference: "ps-1_PMCKDU_1" });
    expect(flw.payoutReference("ps-1_PMCKDU_1")).toBe("ps-1");

    const live = reply(200, { data: { id: 5, status: "NEW" } });
    const real = createFlutterwave({ secretKey: "FLWSECK-x", fetch: live });
    await real.sendPayout(send);
    expect(sent(live).reference).toBe("ps-1");
    expect(real.startTestPayIn).toBeUndefined();
  });

  it("knows a refusal from a repeat and from no clear answer", async () => {
    const answer = (status: number, message: string) => using(status, { message }).sendPayout(send);
    expect(await answer(400, "Invalid account")).toMatchObject({
      status: "failed",
      failureReason: "Invalid account",
    });
    expect(await answer(400, "Payout with this ref already exists")).toMatchObject({ status: "in_flight" });
    await expect(answer(502, "")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("finds a payout only by its exact reference", async () => {
    const data = [
      { id: 1, reference: "ps-11_PMCKDU_1", status: "SUCCESSFUL" },
      { id: 2, reference: "ps-1_PMCKDU_1", status: "FAILED", complete_message: "No such account" },
    ];
    expect(await using(200, { data }).findPayout("ps-1")).toMatchObject({
      status: "failed",
      failureReason: "No such account",
    });
    expect(await using(200, { data }).findPayout("ps-2")).toBeNull();
  });
});
