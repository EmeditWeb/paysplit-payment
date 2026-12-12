"use client";

import { useAuth } from "@clerk/nextjs";
import type { AdminMember, AdminTestSalaryResult } from "@paysplit/contracts";
import { Button, formatMoney, Input, Modal, onAmountInput, Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { call } from "./api";

/** Pays a member a test salary and shows how their rules split it. Open while there is a member. */
export function TestPayIn({ member, onClose }: { member: AdminMember | null; onClose: () => void }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AdminTestSalaryResult | null>(null);
  function close() {
    if (busy) return;
    setResult(null);
    setError("");
    onClose();
  }
  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!member || busy) return;
    const [naira = "0", kobo = ""] = String(new FormData(event.currentTarget).get("amount"))
      .replaceAll(",", "")
      .split(".");
    setBusy(true);
    setError("");
    try {
      const money = { amountMinor: Number(naira) * 100 + Number(kobo.padEnd(2, "0")), currency: "NGN" };
      setResult(
        await call<AdminTestSalaryResult>(await getToken(), `/v1/admin/members/${member.id}/test-salaries`, {
          money,
        }),
      );
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const split = result?.split;
  return (
    <Modal
      open={member !== null}
      onClose={close}
      title="Send a test salary"
      description={member ? `To ${member.name}. Test mode, so no real money moves.` : ""}
      actions={
        result ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="outline" disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" form={formId} disabled={busy}>
              {busy ? "Sending…" : "Pay salary"}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="grid gap-3" role="status">
          <Toast
            tone={split ? "success" : "info"}
            title={split ? "The salary arrived and was split" : "The salary is on its way"}
          />
          {split ? (
            <dl className="divide-y divide-border text-sm">
              {[
                { label: "Salary received", money: split.salary },
                ...split.parts.map((part) => ({ label: `To ${part.name}`, money: part.money })),
                { label: "Left in the salary account", money: split.remaining },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 py-3">
                  <dt className="min-w-0 text-gray-700 [overflow-wrap:anywhere]">{row.label}</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(row.money)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm">It will show under Salaries once Flutterwave confirms it.</p>
          )}
        </div>
      ) : (
        <form id={formId} onSubmit={(event) => void pay(event)} className="grid gap-3">
          <Input
            name="amount"
            label="Amount (₦)"
            onInput={onAmountInput}
            placeholder="e.g. 850,000"
            hint={
              member?.expectedSalary
                ? `Their usual salary is ${formatMoney(member.expectedSalary)}.`
                : "From ₦100 to ₦5,000,000."
            }
            inputMode="decimal"
            pattern="[0-9]{1,3}(,?[0-9]{3})*([.][0-9]{1,2})?"
            required
            disabled={busy}
          />
          {busy ? (
            <p role="status" className="text-sm text-gray-700">
              Flutterwave is confirming the payment. This takes up to 30 seconds, then the split shows here.
            </p>
          ) : null}
          {error ? <Toast tone="danger" title={error} /> : null}
        </form>
      )}
    </Modal>
  );
}
