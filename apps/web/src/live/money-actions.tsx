"use client";

import { useAuth } from "@clerk/nextjs";
import type { MoneySummary } from "@paysplit/contracts";
import { Button, type CursorPage, formatMoney, Modal, type Money } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { Transaction } from "@/screens/fixtures";
import { Details, type FormValues, ScreenForm } from "@/screens/shared";
import { useNotice } from "./notice";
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

/** Runs one money call at a time, shows its error in a notice, and reloads the page's figures when it worked. */
function useAction() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [notice, show] = useNotice();
  const [busy, setBusy] = useState(false);
  async function run<T>(work: (token: string | null) => Promise<T>): Promise<T | null> {
    setBusy(true);
    try {
      const result = await work(await getToken());
      router.refresh();
      return result;
    } catch (err) {
      show({ tone: "danger", title: err instanceof Error ? err.message : "Something went wrong." });
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, notice, show };
}

/** Test mode only: pays the member a salary that isn't real money, through the same path a real one takes. */
export function TestSalary({ suggested }: { suggested: Money }) {
  const { run, busy, notice, show } = useAction();
  const [open, setOpen] = useState(false);
  async function submit(values: FormValues) {
    const money = values.money;
    if (typeof money !== "object" || !("amountMinor" in money)) return;
    const result = await run((token) => moneyApi.testSalary(token, money));
    if (!result) return;
    setOpen(false);
    show(
      result.status === "arrived"
        ? { tone: "success", title: "Your test salary arrived and your rules ran." }
        : { tone: "info", title: "Your test salary is on its way." },
    );
  }
  return (
    <div className="mt-4 grid gap-2">
      <Button variant="outline" onClick={() => setOpen(true)}>
        Send test salary
      </Button>
      <p className="text-center text-xs text-gray-700">Test mode. No real money moves.</p>
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Send a test salary"
        description="It takes up to 30 seconds to arrive, then your split rules run on it."
      >
        <ScreenForm
          onSubmit={(values) => void submit(values)}
          submitting={busy}
          label="Send test salary"
          fields={[
            {
              name: "money",
              label: "Amount (₦)",
              format: "money",
              initial: (suggested.amountMinor / 100).toFixed(2),
            },
          ]}
        />
      </Modal>
      {notice}
    </div>
  );
}

/** Offers to split what is left of the newest salary, and shows exactly what will happen first. */
export function RunNow({ plan }: { plan: MoneySummary["runNow"] }) {
  const { run, busy, notice, show } = useAction();
  const [open, setOpen] = useState(false);
  async function confirm() {
    const done = await run(moneyApi.runNow);
    setOpen(false);
    if (done) show({ tone: "success", title: "Your rules ran." });
  }
  return (
    <>
      {plan.parts.length ? (
        <Banner
          title="Money left to split"
          text={`Your rules can still split ${formatMoney(plan.total)} of your last salary.`}
          action={<Button onClick={() => setOpen(true)}>Run now</Button>}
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
            <Button disabled={busy} onClick={() => void confirm()}>
              {busy ? "Running…" : "Run now"}
            </Button>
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
      {notice}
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
