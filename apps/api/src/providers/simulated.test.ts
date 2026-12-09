import { describe, expect, it } from "vitest";
import { createSimulatedProvider, simulatedOutcomes } from "./simulated.js";

const payout = (reference: string, accountNumber: string) => ({
  reference,
  bankCode: "044",
  accountNumber,
  amountKobo: 1_500_000n,
  narration: "Rent",
});

describe("simulated payment provider", () => {
  it("gives each member a stable, obviously fake salary account", async () => {
    const p = createSimulatedProvider();
    const input = {
      customerReference: "u1",
      email: "a@b.c",
      firstName: "Ada",
      lastName: "Obi",
      identity: { method: "bvn" as const, number: "22222222222" },
      phoneNumber: "08000000000",
    };
    const a = await p.createSalaryAccount(input);
    expect(a.accountNumber).toMatch(/^99\d{8}$/);
    expect(a.accountName).toBe("PaySplit/Ada Obi");
    expect(await p.createSalaryAccount(input)).toEqual(a);
  });

  it("succeeds, fails or delays by the account number's last digits", async () => {
    const p = createSimulatedProvider();
    expect((await p.sendPayout(payout("r1", "0123456789"))).status).toBe("succeeded");
    const failed = await p.sendPayout(payout("r2", `012345${simulatedOutcomes.fails}`));
    expect(failed.status).toBe("failed");
    expect(failed.failureReason).toMatch(/Simulated/);
    expect((await p.sendPayout(payout("r3", `012345${simulatedOutcomes.delayed}`))).status).toBe("in_flight");
    expect((await p.findPayout("r3"))?.status).toBe("succeeded");
  });

  it("never pays twice for the same reference", async () => {
    const p = createSimulatedProvider();
    const first = await p.sendPayout(payout("same", "0123456789"));
    const again = await p.sendPayout({
      ...payout("same", `012345${simulatedOutcomes.fails}`),
      amountKobo: 9n,
    });
    expect(again).toEqual(first);
  });

  it("reports an unknown reference as never seen, so a resend is safe", async () => {
    expect(await createSimulatedProvider().findPayout("nope")).toBeNull();
  });

  it("resolves only 10-digit account numbers", async () => {
    const p = createSimulatedProvider();
    expect(await p.resolveAccount({ bankCode: "044", accountNumber: "123" })).toBeNull();
    expect(await p.resolveAccount({ bankCode: "044", accountNumber: "0123456789" })).toEqual({
      accountName: "SIMULATED PAYEE 6789",
    });
  });
});
