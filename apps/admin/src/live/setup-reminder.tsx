"use client";

import { useAuth } from "@clerk/nextjs";
import { type ReminderResult, type SetupStep, setupSteps } from "@paysplit/contracts";
import { Button, Checkbox, Toast } from "@paysplit/ui";
import { useState } from "react";
import { call } from "./api";

/** What the member hasn't finished, and a button that reminds them in their bell. */
export function SetupReminder({
  memberId,
  name,
  unfinished,
}: {
  memberId: string;
  name: string;
  unfinished: SetupStep[];
}) {
  const { getToken } = useAuth();
  const [left, setLeft] = useState<ReadonlySet<SetupStep>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; title: string } | null>(null);
  const steps = unfinished.filter((step) => !left.has(step));

  async function send() {
    setBusy(true);
    setNotice(null);
    try {
      const { sent } = await call<ReminderResult>(
        await getToken(),
        `/v1/admin/members/${memberId}/reminders`,
        {
          steps,
        },
      );
      const skipped = steps.length - sent.length;
      setNotice({
        tone: "success",
        title: `Reminder sent: ${sent.map((step) => setupSteps[step].label).join(", ")}.${
          skipped ? ` ${skipped} left out, because they haven't opened the last one yet.` : ""
        }`,
      });
    } catch (err) {
      setNotice({ tone: "danger", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Unfinished setup" className="grid gap-4 rounded-[20px] border border-border p-5">
      <div>
        <h2 className="text-base font-semibold">Unfinished setup</h2>
        <p className="mt-1 text-sm text-gray-700">
          {name} hasn't done these yet. Each reminder goes to their bell and opens the right page.
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-x-6 gap-y-1" disabled={busy}>
        <legend className="sr-only">Steps to remind them of</legend>
        {unfinished.map((step) => (
          <Checkbox
            key={step}
            label={setupSteps[step].label}
            checked={!left.has(step)}
            onChange={(event) => {
              const next = new Set(left);
              if (event.currentTarget.checked) next.delete(step);
              else next.add(step);
              setLeft(next);
            }}
          />
        ))}
      </fieldset>
      <div>
        <Button disabled={busy || !steps.length} onClick={() => void send()}>
          {busy ? "Sending…" : "Send reminder"}
        </Button>
      </div>
      {notice ? <Toast tone={notice.tone} title={notice.title} /> : null}
    </section>
  );
}
