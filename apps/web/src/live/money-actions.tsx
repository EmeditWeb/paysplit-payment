"use client";

import type { MoneySummary } from "@paysplit/contracts";
import { Button, type CursorPage, formatMoney, Modal, type Money } from "@paysplit/ui";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@/screens/fixtures";
import { Details, type FormValues, ScreenForm } from "@/screens/shared";
import { usePayments } from "./payments";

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
