import { describe, expect, it } from "vitest";
import { withPaystackLookup } from "./paystack.js";

const main = (found: string | null) => ({
  name: "flutterwave" as const,
  listBanks: async () => [
    { code: "100004", name: "Opay" },
    { code: "044", name: "Access Bank" },
    { code: "302", name: "Eartholeum" },
  ],
  resolveAccount: async () => (found ? { accountName: found } : null),
});
const paystackBanks = [
  { code: "999992", name: "OPay Digital Services Limited (OPay)" },
  { code: "044", name: "Access Bank" },
  { code: "063", name: "Access Bank (Diamond)" },
  { code: "302", name: "TAJ Bank" },
];
function fakeFetch(resolve: { status: number; body: unknown }) {
  const asked: string[] = [];
  const http = (async (url: string) => {
    asked.push(url);
    if (url.includes("/bank?")) return Response.json({ data: paystackBanks });
    return Response.json(resolve.body, { status: resolve.status });
  }) as unknown as typeof fetch;
  return { http, asked };
}

describe("Paystack account lookup", () => {
  it("matches the bank by name, so OPay's different code still works", async () => {
    const f = fakeFetch({ status: 200, body: { status: true, data: { account_name: "ADA OBI" } } });
    const banks = withPaystackLookup(main(null), { secretKey: "sk_test_x", fetch: f.http });
    expect(await banks.resolveAccount({ bankCode: "100004", accountNumber: "0123456789" })).toEqual({
      accountName: "ADA OBI",
    });
    expect(f.asked.at(-1)).toContain("bank_code=999992");
  });

  it("never uses a code that means a different bank at Paystack", async () => {
    const f = fakeFetch({ status: 200, body: { data: { account_name: "WRONG BANK" } } });
    const banks = withPaystackLookup(main("RIGHT NAME"), { secretKey: "sk_test_x", fetch: f.http });
    expect(await banks.resolveAccount({ bankCode: "302", accountNumber: "0123456789" })).toEqual({
      accountName: "RIGHT NAME",
    });
    expect(f.asked.some((u) => u.includes("/bank/resolve"))).toBe(false);
  });

  it("asks the main provider when Paystack can't find the account, for its test accounts", async () => {
    const f = fakeFetch({ status: 422, body: { status: false, message: "Could not resolve account name." } });
    const banks = withPaystackLookup(main("Forrest Green"), { secretKey: "sk_test_x", fetch: f.http });
    expect(await banks.resolveAccount({ bankCode: "044", accountNumber: "0690000031" })).toEqual({
      accountName: "Forrest Green",
    });
  });

  it("says plainly when test mode's daily lookups are used up", async () => {
    const f = fakeFetch({
      status: 429,
      body: { status: false, message: "Test mode daily limit of 3 live bank resolves exceeded." },
    });
    const banks = withPaystackLookup(main(null), { secretKey: "sk_test_x", fetch: f.http });
    await expect(
      banks.resolveAccount({ bankCode: "044", accountNumber: "0123456789" }),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
  });
});
