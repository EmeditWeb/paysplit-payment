"use client";

import { useAuth } from "@clerk/nextjs";
import type { MoneySummary, TransferRecipient } from "@paysplit/contracts";
import { Button, type CursorPage, formatMoney, Modal, type Money } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@/screens/fixtures";
import { Details, type FormValues, ScreenForm } from "@/screens/shared";
import { useNotice } from "./notice";
import { usePayments } from "./payments";
import { moneyApi } from "./split-api";

function Banner({ title, text, action }: { title: string; text: string; action: ReactNode }) {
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

type Draft = { to: string; money: Money; recipient: TransferRecipient; key: string };

/**
 * Sends money from the member's salary account to another verified member, found by username or account ID. The
 * sender sees who it is before anything moves, so a typo can't send money to the wrong person.
 */
export function SendMoney() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [notice, show] = useNotice("corner");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setOpen(false);
    setDraft(null);
    setError("");
  };
  const message = (err: unknown) =>
    err instanceof Error ? err.message : "Something went wrong. Please try again.";

  async function check(values: FormValues) {
    const to = String(values.to ?? "").trim();
    const money = values.money;
    if (!to || typeof money !== "object" || !("amountMinor" in money)) return;
    setBusy(true);
    setError("");
    try {
      const recipient = await moneyApi.recipient(await getToken(), to);
      setDraft({ to, money, recipient, key: crypto.randomUUID() });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      // The same key if this is pressed again, so the money is never sent twice.
      await moneyApi.sendToMember(await getToken(), { to: draft.to, money: draft.money, key: draft.key });
      show({ tone: "success", title: `${formatMoney(draft.money)} sent to ${draft.recipient.name}` });
      close();
      router.refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 grid gap-2">
      <Button variant="outline" onClick={() => setOpen(true)}>
        Send to a PaySplit member
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={draft ? "Check before you send" : "Send to a PaySplit member"}
        description={
          draft
            ? "The money leaves your salary account at once and can't be taken back."
            : "Use their PaySplit username or account ID. It arrives at once."
        }
        {...(draft
          ? {
              actions: (
                <>
                  <Button variant="outline" disabled={busy} onClick={() => setDraft(null)}>
                    Back
                  </Button>
                  <Button disabled={busy} onClick={() => void send()}>
                    {busy ? "Sending…" : `Send ${formatMoney(draft.money)}`}
                  </Button>
                </>
              ),
            }
          : {})}
      >
        {draft ? (
          <Details
            items={[
              { label: "To", value: draft.recipient.name },
              ...(draft.recipient.username
                ? [{ label: "Username", value: `@${draft.recipient.username}` }]
                : []),
              { label: "Account ID", value: draft.recipient.accountId },
              { label: "Amount", value: formatMoney(draft.money) },
            ]}
          />
        ) : (
          <ScreenForm
            onSubmit={(values) => void check(values)}
            submitting={busy}
            label="Continue"
            fields={[
              { name: "to", label: "Username or account ID", placeholder: "e.g. @ada or 158010001" },
              { name: "money", label: "Amount (₦)", format: "money", placeholder: "e.g. 50,000" },
            ]}
          />
        )}
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Modal>
      {notice}
    </div>
  );
}

/** Offers to split what is left of the newest salary, and shows exactly what will happen first. */
export function RunNow({ plan }: { plan: MoneySummary["runNow"] }) {
  const { ongoing, runRules } = usePayments();
  const [open, setOpen] = useState(false);
  function confirm() {
    setOpen(false);
    runRules();
  }
  return (
    <>
      {plan.parts.length ? (
        <Banner
          title="Money left to split"
          text={`Your rules can still split ${formatMoney(plan.total)} of your last salary.`}
          action={
            <Button disabled={ongoing} onClick={() => setOpen(true)}>
              Run now
            </Button>
          }
        />
      ) : null}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Run your split rules now?"
        description="This is what will move out of your salary account."
        actions={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirm}>Run now</Button>
          </>
        }
      >
        <Details
          items={[
            ...plan.parts.map((p) => ({ label: p.name, value: formatMoney(p.money) })),
            { label: "Total", value: formatMoney(plan.total) },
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
