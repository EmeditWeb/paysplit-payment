"use client";

import { useAuth } from "@clerk/nextjs";
import type { MoneySummary, TransferRecipient } from "@paysplit/contracts";
import { bankTransferMinimum } from "@paysplit/domain";
import { Button, type CursorPage, formatMoney, Input, Modal, type Money, onAmountInput } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { Transaction } from "@/screens/fixtures";
import { Details, decimalMinor, type FormValues, ScreenForm } from "@/screens/shared";
import { useNotice } from "./notice";
import { PinCancelled, usePaymentPin } from "./payment-pin";
import { usePayments } from "./payments";
import { moneyApi } from "./split-api";

function Banner({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-primary-100 bg-primary-50 p-5">
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-gray-700">{text}</p>
      </div>
      {action}
    </div>
  );
}

/**
 * Test mode only: pays the member a salary that isn't real money, through the same path a real one takes. The window
 * closes at once, with the one it was opened from, and the payment carries on in the corner.
 */
export function TestSalary({ received, onSent }: { received: Money; onSent: () => void }) {
  const { ongoing, sendTestSalary } = usePayments();
  const [open, setOpen] = useState(false);
  function submit(values: FormValues) {
    const money = values.money;
    if (typeof money !== "object" || !("amountMinor" in money)) return;
    setOpen(false);
    onSent();
    sendTestSalary(money, received);
  }
  return (
    <div className="mt-4 grid gap-2">
      <Button variant="outline" disabled={ongoing} onClick={() => setOpen(true)}>
        Send test salary
      </Button>
      <p className="text-center text-xs text-gray-700">Test mode. No real money moves.</p>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Send a test salary"
        description="It takes a few seconds to arrive, then your split rules run on it. You can keep using PaySplit."
      >
        <ScreenForm
          onSubmit={submit}
          submitting={ongoing}
          label="Send test salary"
          fields={[
            {
              name: "money",
              label: "Amount (₦)",
              format: "money",
              placeholder: "e.g. 850,000",
            },
          ]}
        />
      </Modal>
    </div>
  );
}

/** A whole username or a 9-digit account ID: only then is it worth asking who it is. */
const lookupable = (to: string) => {
  const clean = to.trim().replace(/^@/, "");
  return /^\d{9}$/.test(clean) || /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(clean) ? clean : null;
};

/**
 * Sends money from the member's salary account to another verified member. As they type a username or account ID,
 * the member's full name shows under the box, like a bank's account name check, so a typo can't send money to the
 * wrong person.
 */
/** `locked` until the member is verified: the button shows faded and says why instead of opening. */
export function SendMoney({ locked = false }: { locked?: boolean }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [notice, show] = useNotice("corner");
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState<TransferRecipient | null>(null);
  const [lookup, setLookup] = useState<"idle" | "looking" | "none">("idle");
  const [lookupError, setLookupError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // One key per transfer: pressing Send again after an error reuses it, so the money never goes twice.
  const key = useRef(crypto.randomUUID());
  const asked = useRef(0);
  const [pinDialog, withPin] = usePaymentPin();

  useEffect(() => {
    const clean = lookupable(to);
    setRecipient(null);
    setLookupError("");
    if (!clean) {
      setLookup("idle");
      return;
    }
    setLookup("looking");
    const ask = ++asked.current;
    // Waits until typing stops, so a name isn't looked up letter by letter.
    const timer = setTimeout(async () => {
      try {
        const found = await moneyApi.recipient(await getToken(), clean);
        if (ask !== asked.current) return;
        setRecipient(found);
        setLookup("idle");
      } catch (err) {
        if (ask !== asked.current) return;
        setLookup("none");
        setLookupError(err instanceof Error ? err.message : "We couldn't check that. Please try again.");
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [to, getToken]);

  const money = { amountMinor: amount ? decimalMinor(amount) : 0, currency: "NGN" as const };
  const ready = recipient !== null && money.amountMinor > 0 && !busy;

  const close = () => {
    setOpen(false);
    setTo("");
    setAmount("");
    setError("");
  };

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !recipient) return;
    setBusy(true);
    setError("");
    try {
      const input = { to: lookupable(to) ?? to, money, key: key.current };
      await withPin(async (pin) => moneyApi.sendToMember(await getToken(), input, pin));
      show({ tone: "success", title: `${formatMoney(money)} sent to ${recipient.name}` });
      key.current = crypto.randomUUID();
      close();
      router.refresh();
    } catch (err) {
      if (!(err instanceof PinCancelled))
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 grid gap-2">
      {pinDialog}
      <Button
        variant="outline"
        aria-disabled={locked}
        className={locked ? "opacity-50" : undefined}
        onClick={() =>
          locked
            ? show({
                tone: "info",
                title: "Complete your identity verification first. Then you can send money.",
              })
            : setOpen(true)
        }
      >
        Send to a PaySplit member
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Send to a PaySplit member"
        description="It leaves your salary account at once and can't be taken back."
      >
        <form className="grid gap-4" onSubmit={(event) => void send(event)}>
          <div className="grid gap-1.5">
            <Input
              label="Username or account ID"
              name="to"
              placeholder="e.g. @ada or 158010001"
              autoComplete="off"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                key.current = crypto.randomUUID();
              }}
              aria-describedby="send-to-name"
            />
            <p id="send-to-name" aria-live="polite" className="min-h-5 text-sm font-semibold">
              {recipient ? (
                <span className="text-success">{recipient.name}</span>
              ) : lookup === "looking" ? (
                <span className="font-normal text-field-hint">Checking…</span>
              ) : lookup === "none" ? (
                <span className="font-normal text-danger">{lookupError}</span>
              ) : null}
            </p>
          </div>
          <Input
            label="Amount (₦)"
            name="money"
            inputMode="decimal"
            placeholder="e.g. 50,000"
            autoComplete="off"
            value={amount}
            onInput={onAmountInput}
            onChange={(event) => {
              setAmount(event.target.value);
              key.current = crypto.randomUUID();
            }}
          />
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={!ready}>
            {busy
              ? "Sending…"
              : recipient && money.amountMinor > 0
                ? `Send ${formatMoney(money)} to ${recipient.name.split(" ")[0]}`
                : "Send"}
          </Button>
        </form>
      </Modal>
      {notice}
    </div>
  );
}

/**
 * Offers to split what is left of the newest salary, and shows exactly what will happen first, including how much
 * comes from older money in the salary account (owner decision D1). The PIN is asked only after this.
 */
export function RunNow({ plan }: { plan: MoneySummary["runNow"] }) {
  const { ongoing, runRules } = usePayments();
  const [open, setOpen] = useState(false);
  const usesBalance = plan.fromBalance.amountMinor > 0;
  function confirm() {
    setOpen(false);
    runRules();
  }
  const showsBanner = plan.parts.length > 0 || plan.tooSmall.length > 0;
  return (
    <>
      {showsBanner ? (
        <div className="grid gap-4">
          {plan.parts.length ? (
            <Banner
              title="Money left to split"
              text={
                usesBalance
                  ? `Your rules can still pay ${formatMoney(plan.total)}: ${formatMoney(plan.fromSalary)} from your last salary and ${formatMoney(plan.fromBalance)} from your balance.`
                  : `Your rules can still split ${formatMoney(plan.total)} of your last salary.`
              }
              action={
                <Button data-guide-anchor="run-now" disabled={ongoing} onClick={() => setOpen(true)}>
                  Run now
                </Button>
              }
            />
          ) : null}
          {plan.tooSmall.length ? (
            <Banner
              title={`Not paid: ${plan.tooSmall.join(", ")}`}
              text={`${bankTransferMinimum} Raise the amount in the rule to send it.`}
            />
          ) : null}
        </div>
      ) : null}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Run your split rules now?"
        description={
          usesBalance
            ? `Your last salary only has ${formatMoney(plan.fromSalary)} left, so ${formatMoney(plan.fromBalance)} will come from money already in your salary account.`
            : "This is what will move out of your salary account."
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirm}>{usesBalance ? "Use my balance and run" : "Run now"}</Button>
          </>
        }
      >
        <Details
          items={[
            ...plan.parts.map((p) => ({ label: p.name, value: formatMoney(p.money) })),
            { label: "Total", value: formatMoney(plan.total) },
            ...(usesBalance
              ? [
                  { label: "From your last salary", value: formatMoney(plan.fromSalary) },
                  { label: "From your balance", value: formatMoney(plan.fromBalance) },
                ]
              : []),
          ]}
        />
      </Modal>
    </>
  );
}

/** Every page, so an export is never just the rows that happen to be on screen. */
export async function exportAll(
  first: CursorPage<Transaction>,
  next: (cursor: string) => Promise<CursorPage<Transaction>>,
): Promise<Transaction[]> {
  const rows = [...first.data];
  let cursor = first.nextCursor;
  while (cursor) {
    const page = await next(cursor);
    rows.push(...page.data);
    cursor = page.nextCursor;
  }
  return rows;
}
