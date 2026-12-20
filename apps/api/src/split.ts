import {
  AppError,
  type BankView,
  type BeneficiaryInput,
  type BeneficiaryView,
  type CardView,
  type Money,
  onboardingFrom,
  type SalarySourceInput,
  type SetupState,
  type SplitRuleInput,
  type SplitRulePatch,
  type SplitRuleView,
  type WalletInput,
  type WalletView,
} from "@paysplit/contracts";
import type { Beneficiary, PaymentCardRow } from "@paysplit/db";
import { bankTransferMinimum, minBankTransferKobo, nextPayday } from "@paysplit/domain";
import type { z } from "zod";
import { logActivity } from "./activity.js";
import {
  DestinationHasRule,
  type NamedRule,
  RuleHasHistory,
  type Services,
  type WalletWithBalance,
} from "./services.js";

/** More than anyone needs, and it keeps a script from filling the database. */
export const maxDestinations = 50;

const conflict = (message: string) => new AppError("CONFLICT", { message });
const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_FAILED", { details: [{ field, message }] });
const ngn = (kobo: bigint): Money => ({ amountMinor: Number(kobo), currency: "NGN" });

const walletView = (w: WalletWithBalance): WalletView => ({
  id: w.id,
  name: w.name,
  category: w.category as WalletView["category"],
  target: w.targetKobo === null ? null : ngn(w.targetKobo),
  accent: w.accent,
  balance: ngn(w.balanceKobo),
  received: ngn(w.receivedKobo),
  movedBack: ngn(w.movedBackKobo),
  createdAt: w.createdAt.toISOString(),
});
const beneficiaryView = (b: Beneficiary): BeneficiaryView => ({
  id: b.id,
  name: b.resolvedAccountName,
  bankCode: b.bankCode,
  bankName: b.bankName,
  accountNumber: b.accountNumber,
  category: b.category as BeneficiaryView["category"],
  narration: b.narration,
  createdAt: b.createdAt.toISOString(),
});
const ruleView = (r: NamedRule): SplitRuleView => ({
  id: r.id,
  name: r.name,
  destination: {
    type: r.walletId ? "wallet" : "beneficiary",
    id: (r.walletId ?? r.beneficiaryId) as string,
    name: r.destinationName,
  },
  allocation: r.fixedKobo !== null ? { money: ngn(r.fixedKobo) } : { basisPoints: r.basisPoints as number },
  priority: r.priority,
  status: r.status,
  allocatedThisMonth: ngn(r.allocatedThisMonthKobo),
  createdAt: r.createdAt.toISOString(),
});
const cardView = (c: PaymentCardRow): CardView => ({
  brand: c.brand,
  cardholderName: c.cardholderName,
  last4: c.last4,
  expiryMonth: c.expiryMonth,
  expiryYear: c.expiryYear,
  test: c.provider === "test",
});
/** Exactly one of the two amount columns is set; the database checks this too. */
const amounts = (a: z.infer<typeof SplitRuleInput>["allocation"]) =>
  "money" in a
    ? { fixedKobo: BigInt(a.money.amountMinor), basisPoints: null }
    : { fixedKobo: null, basisPoints: a.basisPoints };

/** A fixed amount the bank would refuse is stopped here. A percentage depends on the salary, so each run checks it. */
function checkMinimum(type: "wallet" | "beneficiary", a: z.infer<typeof SplitRuleInput>["allocation"]) {
  if (type === "beneficiary" && "money" in a && BigInt(a.money.amountMinor) < minBankTransferKobo)
    throw invalid("allocation", bankTransferMinimum);
}

/**
 * Setup and everything a split needs: salary source, wallets, beneficiaries and rules, plus the member's card. All but
 * the card can be done before verification. This layer checks that every id belongs to the member asking.
 */
export function createSplit(s: Services, opts: { now?: () => Date } = {}) {
  const now = opts.now ?? (() => new Date());

  /** A bell message. The change is already saved, so nobody waits for it and failing doesn't fail the request. */
  const tell = (memberId: string, title: string, body: string, link: string) => {
    logActivity(s, { category: "activity", action: "setup_change", memberId, detail: `${title}: ${body}` });
    s.background(
      s.money
        .notify(memberId, { kind: "account", title, body, link })
        .then(() => s.realtime.publish(memberId))
        .catch(() => {}),
    );
  };

  /** Where setup stands. When the last part is in place and the member is verified, unlocks their money features. */
  async function setup(memberId: string): Promise<SetupState> {
    const p = await s.split.progress(memberId);
    const m = p?.member;
    const salarySource =
      m?.employerName && m.expectedSalaryKobo !== null && m.payday !== null
        ? {
            employerName: m.employerName,
            monthlySalary: ngn(m.expectedSalaryKobo),
            payday: m.payday,
            nextPayday: nextPayday(m.payday, now()).toISOString(),
          }
        : null;
    const nextStep = !salarySource
      ? "income"
      : !p?.hasWallet
        ? "wallet"
        : !p.hasBeneficiary
          ? "recipient"
          : !p.hasRule
            ? "rule"
            : "complete";
    // Checked on every read too, so a Clerk outage at the last step heals on the next visit.
    if (
      nextStep === "complete" &&
      m?.kycStatus === "approved" &&
      onboardingFrom((await s.getMember(memberId))?.publicMetadata ?? {}) !== "verified"
    )
      await s.setOnboarding(memberId, "verified");
    return { nextStep, salarySource, testAccount: s.testAccount };
  }

  async function saveSalarySource(memberId: string, input: z.infer<typeof SalarySourceInput>) {
    await s.split.saveSalarySource(memberId, {
      employerName: input.employerName,
      expectedSalaryKobo: BigInt(input.monthlySalary.amountMinor),
      payday: input.payday,
    });
    return setup(memberId);
  }

  const walletRow = (input: z.infer<typeof WalletInput>) => ({
    name: input.name,
    category: input.category,
    targetKobo: input.target ? BigInt(input.target.amountMinor) : null,
    accent: input.accent,
  });
  const wallets = async (memberId: string) => (await s.split.wallets(memberId)).map(walletView);

  async function createWallet(memberId: string, input: z.infer<typeof WalletInput>) {
    if ((await s.split.wallets(memberId)).length >= maxDestinations)
      throw conflict(`You can have up to ${maxDestinations} wallets.`);
    const created = walletView(await s.split.createWallet(memberId, walletRow(input)));
    tell(
      memberId,
      "Wallet created",
      `${created.name} is ready for your salary splits.`,
      `/destinations/wallets/${created.id}`,
    );
    return created;
  }

  async function updateWallet(memberId: string, id: string, input: z.infer<typeof WalletInput>) {
    if (!(await s.split.updateWallet(memberId, id, walletRow(input)))) throw new AppError("NOT_FOUND");
    return (await wallets(memberId)).find((w) => w.id === id) as WalletView;
  }

  /** Banks by name. The provider lists a few different banks under one name; those also show their code. */
  async function banks(): Promise<BankView[]> {
    const all = await s.banks.listBanks();
    const seen = new Map<string, number>();
    for (const b of all) seen.set(b.name, (seen.get(b.name) ?? 0) + 1);
    return all
      .map((b) => ({ code: b.code, name: (seen.get(b.name) ?? 0) > 1 ? `${b.name} (${b.code})` : b.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * The name the bank gave, signed for this member, account and 15 minutes. Saving with it skips a second lookup, which
   * matters because Paystack's test mode allows only 3 real-account lookups a day. The name can't be changed without
   * breaking the signature, so it is still never the browser's word.
   */
  const lookupProof = (
    memberId: string,
    a: { bankCode: string; accountNumber: string },
    name: string,
    exp: number,
  ) => s.idSecrets.hash("bank-lookup", `${memberId}|${a.bankCode}|${a.accountNumber}|${name}|${exp}`);
  function signLookup(memberId: string, a: { bankCode: string; accountNumber: string }, name: string) {
    const exp = now().getTime() + 15 * 60_000;
    const head = Buffer.from(JSON.stringify({ n: name, e: exp })).toString("base64url");
    return `${head}.${lookupProof(memberId, a, name, exp)}`;
  }
  function checkedName(memberId: string, a: { bankCode: string; accountNumber: string }, token?: string) {
    if (!token) return null;
    try {
      const [head, proof] = token.split(".");
      const { n, e } = JSON.parse(Buffer.from(head ?? "", "base64url").toString()) as {
        n: string;
        e: number;
      };
      if (typeof n !== "string" || typeof e !== "number" || e < now().getTime()) return null;
      return proof === lookupProof(memberId, a, n, e) ? n : null;
    } catch {
      return null;
    }
  }

  async function resolveAccount(memberId: string, input: { bankCode: string; accountNumber: string }) {
    const bank = (await banks()).find((b) => b.code === input.bankCode);
    if (!bank) throw invalid("bankCode", "Choose a bank from the list.");
    const found = await s.banks.resolveAccount(input);
    if (!found)
      throw invalid("accountNumber", "We couldn't find that account. Check the bank and account number.");
    return {
      accountName: found.accountName,
      bankName: bank.name,
      lookupToken: signLookup(memberId, input, found.accountName),
    };
  }

  /** The name is always looked up here, never taken from the browser, so it can't be made up. */
  async function beneficiaryRow(
    memberId: string,
    input: z.infer<typeof BeneficiaryInput>,
    existingId?: string,
  ) {
    const saved = await s.split.beneficiaries(memberId);
    if (existingId && !saved.some((b) => b.id === existingId)) throw new AppError("NOT_FOUND");
    if (!existingId && saved.length >= maxDestinations)
      throw conflict(`You can have up to ${maxDestinations} beneficiaries.`);
    if (
      saved.some(
        (b) =>
          b.id !== existingId && b.bankCode === input.bankCode && b.accountNumber === input.accountNumber,
      )
    )
      throw conflict("You've already saved this account.");
    const known = checkedName(memberId, input, input.lookupToken);
    const bank = (await banks()).find((b) => b.code === input.bankCode);
    const { accountName, bankName } =
      known && bank ? { accountName: known, bankName: bank.name } : await resolveAccount(memberId, input);
    return {
      name: accountName,
      resolvedAccountName: accountName,
      category: input.category,
      bankCode: input.bankCode,
      bankName,
      accountNumber: input.accountNumber,
      narration: input.narration || null,
    };
  }
  const beneficiaries = async (memberId: string) =>
    (await s.split.beneficiaries(memberId)).map(beneficiaryView);

  async function createBeneficiary(memberId: string, input: z.infer<typeof BeneficiaryInput>) {
    const created = beneficiaryView(
      await s.split.createBeneficiary(memberId, await beneficiaryRow(memberId, input)),
    );
    tell(
      memberId,
      "Beneficiary added",
      `${created.name}, ${created.bankName}.`,
      `/destinations/beneficiaries/${created.id}`,
    );
    return created;
  }

  async function updateBeneficiary(memberId: string, id: string, input: z.infer<typeof BeneficiaryInput>) {
    await s.split.updateBeneficiary(memberId, id, await beneficiaryRow(memberId, input, id));
    return (await beneficiaries(memberId)).find((b) => b.id === id) as BeneficiaryView;
  }

  const rules = async (memberId: string) => (await s.split.rules(memberId)).map(ruleView);
  const ruleById = async (memberId: string, id: string) => {
    const rule = (await rules(memberId)).find((r) => r.id === id);
    if (!rule) throw new AppError("NOT_FOUND");
    return rule;
  };

  async function createRule(memberId: string, input: z.infer<typeof SplitRuleInput>) {
    const { type, id } = input.destination;
    const mine = type === "wallet" ? await s.split.wallets(memberId) : await s.split.beneficiaries(memberId);
    if (!mine.some((d) => d.id === id))
      throw invalid(
        "destinationId",
        `Choose one of your ${type === "wallet" ? "wallets" : "beneficiaries"}.`,
      );
    checkMinimum(type, input.allocation);
    const ruleId = await s.split
      .createRule(memberId, {
        name: input.name,
        walletId: type === "wallet" ? id : null,
        beneficiaryId: type === "beneficiary" ? id : null,
        ...amounts(input.allocation),
        priority: input.priority,
        status: input.status,
      })
      .catch((err: unknown) => {
        if (err instanceof DestinationHasRule) throw conflict(err.message);
        throw err;
      });
    await setup(memberId);
    tell(memberId, "Split rule added", input.name, "/split-rules");
    return ruleById(memberId, ruleId);
  }

  async function updateRule(memberId: string, id: string, change: z.infer<typeof SplitRulePatch>) {
    const { allocation, name, priority, status } = change;
    if (status === "active" && (await s.split.progress(memberId))?.member.kycStatus !== "approved")
      throw new AppError("FORBIDDEN", { message: "Verify your identity to turn this rule on." });
    if (allocation) checkMinimum((await ruleById(memberId, id)).destination.type, allocation);
    const found = await s.split.updateRule(memberId, id, {
      ...(name !== undefined ? { name } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(allocation ? amounts(allocation) : {}),
    });
    if (!found) throw new AppError("NOT_FOUND");
    const rule = await ruleById(memberId, id);
    const what = status === "paused" ? "paused" : status === "active" ? "turned on" : "changed";
    tell(memberId, `Split rule ${what}`, rule.name, "/split-rules");
    return rule;
  }

  async function deleteRule(memberId: string, id: string) {
    const rule = await ruleById(memberId, id);
    const found = await s.split.deleteRule(memberId, id).catch((err: unknown) => {
      if (err instanceof RuleHasHistory) throw conflict(err.message);
      throw err;
    });
    if (!found) throw new AppError("NOT_FOUND");
    tell(memberId, "Split rule deleted", rule.name, "/split-rules");
  }

  /** The member's card, issued the first time it is asked for. Safe to call again. */
  async function card(memberId: string): Promise<CardView> {
    const existing = await s.split.card(memberId);
    if (existing) return cardView(existing);
    const member = await s.getMember(memberId);
    if (!member) throw new AppError("NOT_FOUND");
    const cardholderName = `${member.firstName} ${member.lastName}`.trim();
    const issued = await s.cards.issueCard({ customerReference: memberId, cardholderName });
    return cardView(await s.split.saveCard(memberId, s.cards.name, cardholderName, issued));
  }

  async function cardNumber(memberId: string) {
    const row = await s.split.card(memberId);
    if (!row) throw new AppError("NOT_FOUND");
    return { number: await s.cards.revealNumber(row.providerReference) };
  }

  return {
    setup,
    saveSalarySource,
    wallets,
    createWallet,
    updateWallet,
    banks,
    resolveAccount,
    beneficiaries,
    createBeneficiary,
    updateBeneficiary,
    rules,
    createRule,
    updateRule,
    deleteRule,
    card,
    cardNumber,
  };
}
