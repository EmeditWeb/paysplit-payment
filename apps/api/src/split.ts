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
import { nextPayday } from "@paysplit/domain";
import type { z } from "zod";
import {
  type ClerkMember,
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

/**
 * Setup and everything a split needs: salary source, wallets, beneficiaries and rules, plus the member's card. Routes
 * let only verified members in; this layer checks that every id belongs to the member asking.
 */
export function createSplit(s: Services, opts: { now?: () => Date } = {}) {
  const now = opts.now ?? (() => new Date());

  /** A bell message. The change itself is already saved, so failing to announce it must not fail the request. */
  async function tell(member: ClerkMember, title: string, body: string) {
    await s.money.notify(member.id, { kind: "account", title, body }).catch(() => {});
    await s.realtime.publish(member.id).catch(() => {});
  }

  /** Where setup stands. When the last part is in place, unlocks the member's money features. */
  async function setup(member: ClerkMember): Promise<SetupState> {
    const p = await s.split.progress(member.id);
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
    if (nextStep === "complete" && onboardingFrom(member.publicMetadata) !== "verified")
      await s.setOnboarding(member.id, "verified");
    return { nextStep, salarySource, testAccount: s.testAccount };
  }

  async function saveSalarySource(member: ClerkMember, input: z.infer<typeof SalarySourceInput>) {
    await s.split.saveSalarySource(member.id, {
      employerName: input.employerName,
      expectedSalaryKobo: BigInt(input.monthlySalary.amountMinor),
      payday: input.payday,
    });
    return setup(member);
  }

  const walletRow = (input: z.infer<typeof WalletInput>) => ({
    name: input.name,
    category: input.category,
    targetKobo: input.target ? BigInt(input.target.amountMinor) : null,
    accent: input.accent,
  });
  const wallets = async (member: Pick<ClerkMember, "id">) =>
    (await s.split.wallets(member.id)).map(walletView);

  async function createWallet(member: ClerkMember, input: z.infer<typeof WalletInput>) {
    if ((await s.split.wallets(member.id)).length >= maxDestinations)
      throw conflict(`You can have up to ${maxDestinations} wallets.`);
    const created = walletView(await s.split.createWallet(member.id, walletRow(input)));
    await tell(member, "Wallet created", `${created.name} is ready for your salary splits.`);
    return created;
  }

  async function updateWallet(member: ClerkMember, id: string, input: z.infer<typeof WalletInput>) {
    if (!(await s.split.updateWallet(member.id, id, walletRow(input)))) throw new AppError("NOT_FOUND");
    return (await wallets(member)).find((w) => w.id === id) as WalletView;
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

  async function resolveAccount(input: { bankCode: string; accountNumber: string }) {
    const bank = (await banks()).find((b) => b.code === input.bankCode);
    if (!bank) throw invalid("bankCode", "Choose a bank from the list.");
    const found = await s.banks.resolveAccount(input);
    if (!found)
      throw invalid("accountNumber", "We couldn't find that account. Check the bank and account number.");
    return { accountName: found.accountName, bankName: bank.name };
  }

  /** The name is always looked up here, never taken from the browser, so it can't be made up. */
  async function beneficiaryRow(
    member: ClerkMember,
    input: z.infer<typeof BeneficiaryInput>,
    existingId?: string,
  ) {
    const saved = await s.split.beneficiaries(member.id);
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
    const { accountName, bankName } = await resolveAccount(input);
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
  const beneficiaries = async (member: ClerkMember) =>
    (await s.split.beneficiaries(member.id)).map(beneficiaryView);

  async function createBeneficiary(member: ClerkMember, input: z.infer<typeof BeneficiaryInput>) {
    const created = beneficiaryView(
      await s.split.createBeneficiary(member.id, await beneficiaryRow(member, input)),
    );
    await tell(member, "Beneficiary added", `${created.name}, ${created.bankName}.`);
    return created;
  }

  async function updateBeneficiary(member: ClerkMember, id: string, input: z.infer<typeof BeneficiaryInput>) {
    await s.split.updateBeneficiary(member.id, id, await beneficiaryRow(member, input, id));
    return (await beneficiaries(member)).find((b) => b.id === id) as BeneficiaryView;
  }

  const rules = async (member: Pick<ClerkMember, "id">) => (await s.split.rules(member.id)).map(ruleView);
  const ruleById = async (member: ClerkMember, id: string) => {
    const rule = (await rules(member)).find((r) => r.id === id);
    if (!rule) throw new AppError("NOT_FOUND");
    return rule;
  };

  async function createRule(member: ClerkMember, input: z.infer<typeof SplitRuleInput>) {
    const { type, id } = input.destination;
    const mine =
      type === "wallet" ? await s.split.wallets(member.id) : await s.split.beneficiaries(member.id);
    if (!mine.some((d) => d.id === id))
      throw invalid(
        "destinationId",
        `Choose one of your ${type === "wallet" ? "wallets" : "beneficiaries"}.`,
      );
    const ruleId = await s.split
      .createRule(member.id, {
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
    await setup(member);
    await tell(member, "Split rule added", input.name);
    return ruleById(member, ruleId);
  }

  async function updateRule(member: ClerkMember, id: string, change: z.infer<typeof SplitRulePatch>) {
    const { allocation, name, priority, status } = change;
    const found = await s.split.updateRule(member.id, id, {
      ...(name !== undefined ? { name } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(allocation ? amounts(allocation) : {}),
    });
    if (!found) throw new AppError("NOT_FOUND");
    const rule = await ruleById(member, id);
    const what = status === "paused" ? "paused" : status === "active" ? "turned on" : "changed";
    await tell(member, `Split rule ${what}`, rule.name);
    return rule;
  }

  async function deleteRule(member: ClerkMember, id: string) {
    const rule = await ruleById(member, id);
    const found = await s.split.deleteRule(member.id, id).catch((err: unknown) => {
      if (err instanceof RuleHasHistory) throw conflict(err.message);
      throw err;
    });
    if (!found) throw new AppError("NOT_FOUND");
    await tell(member, "Split rule deleted", rule.name);
  }

  /** The member's card, issued the first time it is asked for. Safe to call again. */
  async function card(member: ClerkMember): Promise<CardView> {
    const existing = await s.split.card(member.id);
    if (existing) return cardView(existing);
    const cardholderName = `${member.firstName} ${member.lastName}`.trim();
    const issued = await s.cards.issueCard({ customerReference: member.id, cardholderName });
    return cardView(await s.split.saveCard(member.id, s.cards.name, cardholderName, issued));
  }

  async function cardNumber(member: ClerkMember) {
    const row = await s.split.card(member.id);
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
