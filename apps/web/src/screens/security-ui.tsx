"use client";

import { Button, Input } from "@paysplit/ui";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

export type SecurityFeedback = {
  status: "loading" | "error" | "success" | "cancelled";
  message?: string;
};

const messages = {
  loading: "Please wait…",
  error: "Something went wrong. Try again.",
  success: "Done.",
  cancelled: "Action cancelled.",
};

export function SecurityNotice({ feedback }: { feedback: SecurityFeedback | undefined }) {
  if (!feedback) return null;
  const { status, message } = feedback;
  const tone = status === "error" ? "bg-danger-bg" : status === "success" ? "bg-success-bg" : "bg-primary-50";
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={`rounded-xl px-3 py-2 text-sm text-charcoal ${tone}`}
    >
      {message ?? messages[status]}
    </p>
  );
}

export function SecurityHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
      {children}
    </h3>
  );
}

export const securityActions = "grid gap-2 sm:flex sm:flex-wrap sm:justify-end";
export const securityOutline = "border border-border text-primary-700";

export function SecurityCodeForm({
  method,
  busy,
  onSubmit,
  label = "Continue",
}: {
  method: "password" | "email_code" | "totp" | "backup_code";
  busy: boolean;
  onSubmit: (value: string) => void;
  label?: string;
}) {
  const [value, setValue] = useState("");
  const password = method === "password";
  const backup = method === "backup_code";
  const numeric = !password && !backup;
  const credential = password ? value : value.trim();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && credential) onSubmit(credential);
  }
  return (
    <form onSubmit={submit} className="grid gap-3" aria-busy={busy}>
      <Input
        label={password ? "Password" : backup ? "Backup code" : "6-digit code"}
        type={password ? "password" : "text"}
        autoComplete={password ? "current-password" : "one-time-code"}
        inputMode={numeric ? "numeric" : "text"}
        pattern={numeric ? "[0-9]{6}" : undefined}
        maxLength={numeric ? 6 : undefined}
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={busy}
        value={value}
        onChange={(event) =>
          setValue(numeric ? event.currentTarget.value.replace(/\D/g, "") : event.currentTarget.value)
        }
      />
      <Button type="submit" disabled={busy}>
        {label}
      </Button>
    </form>
  );
}

export function securityTerminal(feedback: SecurityFeedback | undefined) {
  return feedback?.status === "success" || feedback?.status === "cancelled";
}
