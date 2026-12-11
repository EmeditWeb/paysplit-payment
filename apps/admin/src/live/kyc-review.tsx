"use client";

import { useAuth } from "@clerk/nextjs";
import type { AdminMember, AdminMemberDetail, KycDecision } from "@paysplit/contracts";
import { Button, Input, Modal, Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";
import { call } from "./api";

const choices = {
  approve: {
    label: "Approve",
    title: "Approve this member?",
    text: "This unlocks their account and creates their salary account number. It can't be undone here.",
  },
  retry: {
    label: "Ask for another try",
    title: "Ask for another face check",
    text: "They get one more try. If that fails too, it comes back to this list.",
  },
  reject: {
    label: "Reject",
    title: "Reject this member?",
    text: "They won't be able to verify or use PaySplit. It can't be undone here.",
  },
} as const;
type Choice = keyof typeof choices;

/** Shown on a member who is waiting for a person to decide their verification. */
export function KycReview({
  member,
  kyc,
  canReview,
}: {
  member: AdminMember;
  kyc: NonNullable<AdminMemberDetail["kyc"]>;
  canReview: boolean;
}) {
  const { getToken } = useAuth();
  const router = useRouter();
  const formId = useId();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = (next: Choice | null) => {
    setError("");
    setChoice(next);
  };
  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || busy) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    const body: KycDecision = choice === "approve" ? { decision: choice } : { decision: choice, reason };
    setBusy(true);
    setError("");
    try {
      await call(await getToken(), `/v1/admin/members/${member.id}/kyc-decision`, body);
      setChoice(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Verification review"
      className="grid gap-4 rounded-[20px] border border-primary-100 bg-primary-50 p-5"
    >
      <div>
        <h2 className="text-base font-semibold">This member is waiting for your decision</h2>
        <p className="mt-1 text-sm text-gray-700">
          {kyc.method.toUpperCase()} {kyc.maskedIdNumber} was found. Face check tries: {kyc.faceAttempts}.
        </p>
        <dl className="mt-3 grid gap-1 text-sm text-gray-700">
          <div>
            <dt className="inline font-semibold">Why it needs you: </dt>
            <dd className="inline">{kyc.reason ?? "Not recorded"}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">Weakest match with the ID photo: </dt>
            <dd className="inline">
              {kyc.faceMatch === null ? "Not recorded" : `${Math.round(kyc.faceMatch)}%`}
              {kyc.nameMatched === null ? " (test mode: the sandbox gives every face the same score)" : ""}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-sm text-gray-700">
          Face pictures are never stored, so contact the member at {member.email} if you aren't sure.
        </p>
      </div>
      {canReview ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => open("approve")}>{choices.approve.label}</Button>
          <Button variant="outline" onClick={() => open("retry")}>
            {choices.retry.label}
          </Button>
          <Button variant="outline" onClick={() => open("reject")}>
            {choices.reject.label}
          </Button>
        </div>
      ) : (
        <p className="text-sm font-medium">Only an admin can decide this.</p>
      )}
      <Modal
        open={choice !== null}
        onClose={() => {
          if (!busy) open(null);
        }}
        title={choice ? choices[choice].title : ""}
        {...(choice ? { description: choices[choice].text } : {})}
        actions={
          <>
            <Button variant="outline" disabled={busy} onClick={() => open(null)}>
              Cancel
            </Button>
            <Button type="submit" form={formId} disabled={busy}>
              {busy ? "Saving…" : choice ? choices[choice].label : ""}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={(event) => void decide(event)} className="grid gap-3">
          <p className="text-sm">
            {member.name}, account ID {member.accountId}
          </p>
          {choice && choice !== "approve" ? (
            <Input
              key={choice}
              name="reason"
              label="Reason"
              hint="The member will see this."
              placeholder="e.g. Your face was too dark to see clearly."
              required
              minLength={5}
              maxLength={300}
            />
          ) : null}
          {error ? <Toast tone="danger" title={error} /> : null}
        </form>
      </Modal>
    </section>
  );
}
