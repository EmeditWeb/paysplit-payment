"use client";

import { useAuth } from "@clerk/nextjs";
import type { BankView, BeneficiaryView, MoneySummary, WalletView } from "@paysplit/contracts";
import { Button, type CursorPage, Modal } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DestinationDetail,
  type DestinationDialog,
  DestinationsScreen,
  type DestinationTab,
} from "@/screens/destinations";
import type { SplitRule, Transaction } from "@/screens/fixtures";
import { SetupScreen, type SetupStage } from "@/screens/onboarding";
import type { DashboardData } from "@/screens/overview";
import { type RuleDialog, type RuleFilter, RulesScreen } from "@/screens/rules";
import { Details, type FormValues } from "@/screens/shared";
import { ApiError } from "./api";
import { RunNow } from "./money-actions";
import { useNotice } from "./notice";
import { PinCancelled, usePaymentPin } from "./payment-pin";
import { moneyApi, type PayeeDraft, type RuleDraft, splitApi, type WalletDraft } from "./split-api";
import {
  asItArrives,
  bankOptions,
  beneficiaryInitial,
  everyInflow,
  incomeInitial,
  linkedRule,
  ngn,
  page,
  preview,
  type SplitData,
  toBeneficiary,
  toRule,
  toTransaction,
  toWallet,
  walletInitial,
  withoutRule,
} from "./split-data";
import { LiveDashboard } from "./views";

const text = (values: FormValues, name: string) => String(values[name] ?? "").trim();
const money = (values: FormValues, name: string) => {
  const value = values[name];
  return typeof value === "object" && "amountMinor" in value ? value : null;
};

/** API field names that the forms call something else. */
const formFields: Record<string, string[]> = {
  bankCode: ["bankName"],
  narration: ["narrative"],
  allocation: ["money", "basisPoints"],
};

/** Runs an API call for a form: shows its errors on the fields and in a notice, and says whether it is running. */
function useSave() {
  const { getToken } = useAuth();
  const [notice, show] = useNotice();
  const [errors, setErrors] = useState<Record<string, string>>();
  const [submitting, setSubmitting] = useState(false);

  async function save<T>(work: (token: string | null) => Promise<T>): Promise<T | null> {
    setSubmitting(true);
    setErrors(undefined);
    try {
      const result = await work(await getToken());
      show(null);
      return result;
    } catch (err) {
      if (err instanceof PinCancelled) return null;
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(
            Object.entries(err.fields).flatMap(([field, message]) =>
              (formFields[field] ?? [field]).map((name) => [name, message]),
            ),
          ),
        );
      show({ tone: "danger", title: err instanceof Error ? err.message : "Something went wrong." });
      return null;
    } finally {
      setSubmitting(false);
    }
  }
  return { save, notice, show, form: { submitting, ...(errors ? { errors } : {}) } };
}
type Save = ReturnType<typeof useSave>;

const walletDraft = (values: FormValues): WalletDraft => ({
  name: text(values, "name"),
  category: text(values, "category"),
  target: money(values, "target"),
  accent: text(values, "accentColor").toLowerCase(),
});

/**
 * Saves a beneficiary in two steps: the bank is asked whose account it is, the member confirms the name, and only
 * then is it saved. Money sent to a wrong account is hard to get back.
 */
function useBeneficiary({ save, show, form }: Save, banks: BankView[]) {
  const [found, setFound] = useState<{
    draft: PayeeDraft;
    id: string | undefined;
    accountName: string;
    bankName: string;
    done: (saved: BeneficiaryView) => void;
  } | null>(null);

  async function submit(values: FormValues, done: (saved: BeneficiaryView) => void, id?: string) {
    const bank = banks.find((b) => b.name === text(values, "bankName"));
    if (!bank) return show({ tone: "danger", title: "Choose a bank from the list." });
    const draft = {
      bankCode: bank.code,
      accountNumber: text(values, "accountNumber"),
      category: text(values, "category"),
      narration: text(values, "narrative") || null,
    };
    const account = await save((token) => splitApi.resolve(token, draft));
    if (account) setFound({ draft, id, done, ...account });
  }

  async function confirmed() {
    if (!found) return;
    const saved = await save((token) => splitApi.beneficiary(token, found.draft, found.id));
    setFound(null);
    if (saved) found.done(saved);
  }

  const confirm = (
    <Modal
      open={found !== null}
      onClose={() => setFound(null)}
      title="Is this the right account?"
      description="Check the name before you save. Money sent to the wrong account is hard to get back."
      actions={
        <>
          <Button variant="outline" onClick={() => setFound(null)}>
            Go back
          </Button>
          <Button disabled={form.submitting} onClick={() => void confirmed()}>
            {form.submitting ? "Saving…" : "Yes, save"}
          </Button>
        </>
      }
    >
      {found ? (
        <Details
          items={[
            { label: "Account Name", value: found.accountName },
            { label: "Bank Name", value: found.bankName },
            { label: "Account Number", value: found.draft.accountNumber },
          ]}
        />
      ) : null}
    </Modal>
  );
  return { submit, confirm };
}

/** Reads the rule form. null, with a notice, for the options the split engine doesn't support. */
function ruleDraft(values: FormValues, show: Save["show"]): RuleDraft | null {
  if (text(values, "condition") !== everyInflow || text(values, "mode") !== asItArrives) {
    show({
      tone: "info",
      title: `Only "${everyInflow}" and "${asItArrives}" work for now. Choose those to save this rule.`,
    });
    return null;
  }
  const fixed = money(values, "money");
  return {
    name: text(values, "name"),
    destination: {
      type: values.destinationType === "beneficiary" ? "beneficiary" : "wallet",
      id: text(values, "destinationId"),
    },
    allocation: fixed ? { money: fixed } : { basisPoints: Number(values.basisPoints) },
    priority: Number(values.priority),
  };
}

const setupBack: Partial<Record<SetupStage, SetupStage>> = {
  wallet: "income",
  recipient: "wallet",
  rule: "recipient",
};

export function LiveSetup({
  data: loaded,
  banks,
  dashboard,
  verified,
}: {
  data: SplitData;
  banks: BankView[];
  dashboard: DashboardData;
  verified: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState(loaded);
  const [stage, setStage] = useState<SetupStage>(loaded.setup.nextStep);
  const saving = useSave();
  const { save, show, form, notice } = saving;
  const payee = useBeneficiary(saving, banks);
  // Going back edits what was saved instead of adding a second one.
  const [wallet] = data.wallets;
  const [beneficiary] = data.beneficiaries;
  const source = data.setup.salarySource;

  async function submit(values: FormValues) {
    if (stage === "income") {
      const setup = await save((token) =>
        splitApi.salarySource(token, {
          employerName: text(values, "employerName"),
          monthlySalary: money(values, "monthlySalary") ?? ngn(0),
          payday: Number(values.payday),
        }),
      );
      if (!setup) return;
      setData({ ...data, setup });
      setStage("wallet");
    } else if (stage === "wallet") {
      const saved = await save((token) => splitApi.wallet(token, walletDraft(values), wallet?.id));
      if (!saved) return;
      setData({ ...data, wallets: [saved, ...data.wallets.slice(1)] });
      setStage("recipient");
    } else if (stage === "recipient") {
      await payee.submit(
        values,
        (saved) => {
          setData({ ...data, beneficiaries: [saved, ...data.beneficiaries.slice(1)] });
          setStage("rule");
        },
        beneficiary?.id,
      );
    } else if (stage === "rule") {
      const draft = ruleDraft(values, show);
      const saved = draft && (await save((token) => splitApi.rule(token, draft)));
      if (!saved) return;
      setStage("complete");
      // Reloads the member, so the features setup unlocks are open on the next page.
      router.refresh();
    }
  }

  return (
    <>
      <SetupScreen
        stage={stage}
        verified={verified}
        background={<LiveDashboard data={dashboard} />}
        wallets={data.wallets}
        beneficiaries={data.beneficiaries}
        {...bankOptions(banks, data.setup)}
        initial={{
          ...(source ? { income: incomeInitial(source) } : {}),
          ...(wallet ? { wallet: walletInitial(wallet) } : {}),
          ...(beneficiary ? { recipient: beneficiaryInitial(beneficiary) } : {}),
        }}
        onClose={() => router.push("/dashboard")}
        onStageChange={setStage}
        onPrevious={() => setStage(setupBack[stage] ?? stage)}
        onSkip={() => undefined}
        onSubmit={(values) => void submit(values)}
        {...form}
      />
      {payee.confirm}
      {notice}
    </>
  );
}

const ruleLink = (type: "wallet" | "beneficiary", id: string) =>
  `/split-rules?action=create&type=${type}&destination=${id}`;

export function LiveDestinations({
  data,
  banks,
  transactions,
  initialTab,
  initialDialog,
}: {
  data: SplitData;
  transactions: CursorPage<Transaction>;
  banks: BankView[];
  initialTab: DestinationTab;
  initialDialog: DestinationDialog;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [dialog, setDialog] = useState(initialDialog);
  const saving = useSave();
  const { save, show, form, notice } = saving;
  const payee = useBeneficiary(saving, banks);

  const { getToken } = useAuth();
  const [loadedActivity, setLoadedActivity] = useState<{
    initial: typeof transactions;
    rows: typeof transactions;
  }>();
  const [loadingActivity, setLoadingActivity] = useState(false);
  const activity = loadedActivity?.initial === transactions ? loadedActivity.rows : transactions;
  async function loadMoreActivity() {
    if (!activity.nextCursor || loadingActivity) return;
    setLoadingActivity(true);
    try {
      const query = new URLSearchParams({ type: "wallet", cursor: activity.nextCursor });
      const next = await moneyApi.transactions(await getToken(), query);
      setLoadedActivity({
        initial: transactions,
        rows: { data: [...activity.data, ...next.data.map(toTransaction)], nextCursor: next.nextCursor },
      });
    } catch (error) {
      show({
        tone: "danger",
        title: error instanceof Error ? error.message : "Couldn't load more wallet activity.",
      });
    } finally {
      setLoadingActivity(false);
    }
  }

  async function submit(values: FormValues, thenRule: boolean) {
    const type = dialog === "beneficiary" ? "beneficiary" : "wallet";
    const done = (saved: WalletView | BeneficiaryView) => {
      setDialog(null);
      if (thenRule) return router.push(ruleLink(type, saved.id));
      show({ tone: "success", title: type === "wallet" ? "Wallet created" : "Beneficiary added" });
      router.refresh();
    };
    if (type === "beneficiary") return payee.submit(values, done);
    const saved = await save((token) => splitApi.wallet(token, walletDraft(values)));
    if (saved) done(saved);
  }

  return (
    <>
      <DestinationsScreen
        dialog={dialog}
        onOpen={setDialog}
        tab={tab}
        onTabChange={setTab}
        wallets={page(data.wallets.map(toWallet))}
        beneficiaries={page(data.beneficiaries.map((b) => toBeneficiary(b, data)))}
        transactions={activity}
        loadingActivity={loadingActivity}
        onLoadMoreActivity={() => void loadMoreActivity()}
        {...bankOptions(banks, data.setup)}
        onCreateRule={(values) => void submit(values, true)}
        onSubmit={(values) => void submit(values, false)}
        {...form}
      />
      {payee.confirm}
      {notice}
    </>
  );
}

export function LiveDestinationDetail({
  data,
  banks,
  transactions,
  wallet,
  beneficiary,
}: {
  data: SplitData;
  transactions: CursorPage<Transaction>;
  banks: BankView[];
} & ({ wallet: WalletView; beneficiary?: never } | { wallet?: never; beneficiary: BeneficiaryView })) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DestinationDialog>(null);
  const saving = useSave();
  const { save, show, form, notice } = saving;
  const payee = useBeneficiary(saving, banks);
  const rule = linkedRule(data, (wallet ?? beneficiary).id);
  const [pinDialog, withPin] = usePaymentPin();
  const { getToken } = useAuth();
  // New for each time the form opens, so a double click or a retry can't move the money twice.
  const [moveKey, setMoveKey] = useState("");
  const finish = (title: string) => {
    setDialog(null);
    show({ tone: "success", title });
    router.refresh();
  };
  const done = () => finish("Changes saved");

  async function submit(values: FormValues) {
    if (dialog === "move" && wallet) {
      const amount = money(values, "money") ?? ngn(0);
      const input = { walletId: wallet.id, money: amount, key: moveKey };
      // A wrong PIN is shown in the PIN window; other refusals in the usual notice.
      const moved = await save(() => withPin(async (pin) => moneyApi.move(await getToken(), input, pin)));
      if (moved) finish("Moved to your salary account");
      return;
    }
    if (beneficiary) return payee.submit(values, done, beneficiary.id);
    if (await save((token) => splitApi.wallet(token, walletDraft(values), wallet.id))) done();
  }

  return (
    <>
      {pinDialog}
      <DestinationDetail
        {...(wallet
          ? { wallet: toWallet(wallet), initial: walletInitial(wallet) }
          : { beneficiary: toBeneficiary(beneficiary, data), initial: beneficiaryInitial(beneficiary) })}
        {...(rule ? { linkedRule: rule } : {})}
        {...bankOptions(banks, data.setup)}
        transactions={transactions}
        dialog={dialog}
        onOpen={(open) => {
          if (open === "move") setMoveKey(crypto.randomUUID());
          setDialog(open);
        }}
        onSubmit={(values) => void submit(values)}
        {...form}
      />
      {payee.confirm}
      {notice}
    </>
  );
}

export function LiveRules({
  data,
  runNow,
  create,
  destination,
}: {
  data: SplitData;
  runNow: MoneySummary["runNow"];
  create: boolean;
  destination?: { type: "wallet" | "beneficiary"; id: string } | undefined;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<RuleFilter>("all");
  const [dialog, setDialog] = useState<RuleDialog | null>(create ? "create" : null);
  const [selected, setSelected] = useState<SplitRule | null>(null);
  const { save, show, form, notice } = useSave();
  const rules = data.rules.map(toRule);

  async function createRule(values: FormValues) {
    const draft = ruleDraft(values, show);
    const saved = draft && (await save((token) => splitApi.rule(token, draft)));
    if (!saved) return;
    setDialog(null);
    show(
      saved.status === "draft"
        ? { tone: "info", title: "Split rule saved. It turns on when your identity is verified." }
        : { tone: "success", title: "Split rule activated" },
    );
    router.refresh();
  }

  async function toggle(id: string, active: boolean) {
    if (!(await save((token) => splitApi.ruleStatus(token, id, active ? "active" : "paused")))) return;
    setDialog(null);
    show({ tone: "success", title: active ? "Rule activated" : "Rule paused" });
    router.refresh();
  }

  return (
    <>
      <RulesScreen
        splitRules={page(filter === "all" ? rules : rules.filter((r) => r.status === filter))}
        {...preview(data)}
        allocationRules={rules}
        banner={<RunNow plan={runNow} />}
        wallets={withoutRule(data, data.wallets)}
        beneficiaries={withoutRule(data, data.beneficiaries)}
        destination={destination}
        filter={filter}
        onFilterChange={setFilter}
        dialog={dialog}
        selected={selected}
        onOpen={(open, rule) => {
          setSelected(rule ?? null);
          setDialog(open);
        }}
        onToggle={(id, active) => void toggle(id, active)}
        onEdit={async (id, values) => {
          const fixed = money(values, "money");
          if (
            !(await save((token) =>
              splitApi.editRule(token, id, {
                name: text(values, "name"),
                priority: Number(values.priority),
                allocation: fixed ? { money: fixed } : { basisPoints: Number(values.basisPoints) },
              }),
            ))
          )
            return;
          setDialog(null);
          show({ tone: "success", title: "Rule updated" });
          router.refresh();
        }}
        onDelete={async (id) => {
          if (
            !(await save(async (token) => {
              await splitApi.deleteRule(token, id);
              return true;
            }))
          )
            return;
          setDialog(null);
          show({ tone: "success", title: "Rule deleted" });
          router.refresh();
        }}
        onSubmit={(values) => void createRule(values)}
        {...form}
      />
      {notice}
    </>
  );
}
