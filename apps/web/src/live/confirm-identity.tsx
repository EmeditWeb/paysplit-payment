"use client";

import { useReverification, useSession } from "@clerk/nextjs";
import { isReverificationCancelledError } from "@clerk/nextjs/errors";
import type { SessionVerificationLevel, SessionVerificationResource } from "@clerk/nextjs/types";
import { Button, Input, Modal } from "@paysplit/ui";
import { type FormEvent, type ReactNode, useId, useRef, useState } from "react";
import { describe } from "@/auth/auth-flow";
import { ApiError } from "./api";

type Check = { complete: () => void; cancel: () => void };
/** Our API's "password needed again", in the shape Clerk's hook understands. */
const passwordNeeded = {
  clerk_error: {
    type: "forbidden",
    reason: "reverification-error",
    metadata: { reverification: { level: "first_factor", afterMinutes: 10 } },
  },
};
const orAsk = (error: unknown) => {
  if (error instanceof ApiError && error.code === "CONFIRM_IDENTITY") return passwordNeeded;
  throw error;
};

type Way = "password" | "email_code" | "totp";

const asks: Record<Way, { label: string; hint: string }> = {
  password: { label: "Password", hint: "Enter your password to continue." },
  email_code: { label: "Code", hint: "Enter the code we just sent to your email." },
  totp: { label: "Code", hint: "Enter the code from your authenticator app." },
};

/**
 * Signing out a device or changing a password needs proof it is really the member, unless they gave it in the last
 * ten minutes. Clerk checks this; here we ask in our own window instead of Clerk's. `guard` runs the action, asks
 * when Clerk or our API wants it, then runs it again.
 */
export function useConfirmIdentity(): [
  dialog: ReactNode,
  guard: <T>(action: () => Promise<T>) => Promise<T>,
] {
  const { session } = useSession();
  // Its own id, so two of these windows on one page each submit their own form.
  const formId = useId();
  const check = useRef<Check | null>(null);
  const [open, setOpen] = useState(false);
  const [way, setWay] = useState<Way | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function close(how: "complete" | "cancel") {
    const current = check.current;
    check.current = null;
    setOpen(false);
    current?.[how]();
  }

  /** Moves to whatever Clerk still needs, or finishes. */
  async function next(result: SessionVerificationResource | undefined) {
    setValue("");
    if (result?.status === "complete") return close("complete");
    if (result?.status === "needs_second_factor") {
      if (result.supportedSecondFactors?.some((f) => f.strategy === "totp")) return setWay("totp");
    } else if (result?.status === "needs_first_factor") {
      if (result.supportedFirstFactors?.some((f) => f.strategy === "password")) return setWay("password");
      const email = result.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (email) {
        await session?.prepareFirstFactorVerification({
          strategy: "email_code",
          emailAddressId: email.emailAddressId,
        });
        return setWay("email_code");
      }
    }
    setError("We can't confirm it's you here. Sign out, sign in again, then retry.");
  }

  async function attempt(step: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await step();
    } catch (err) {
      const { errors, message } = describe(err);
      setError(Object.values(errors ?? {})[0] ?? message ?? "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function ask(level: SessionVerificationLevel | undefined) {
    setWay(null);
    setOpen(true);
    void attempt(async () => next(await session?.startVerification({ level: level ?? "first_factor" })));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!way || busy) return;
    void attempt(async () => {
      if (way === "totp")
        return next(await session?.attemptSecondFactorVerification({ strategy: "totp", code: value.trim() }));
      return next(
        await session?.attemptFirstFactorVerification(
          way === "password"
            ? { strategy: "password", password: value }
            : { strategy: "email_code", code: value.trim() },
        ),
      );
    });
  }

  const run = useReverification((action: () => Promise<unknown>) => action().catch(orAsk), {
    onNeedsReverification: ({ complete, cancel, level }) => {
      check.current = { complete, cancel };
      ask(level);
    },
  });

  async function guard<T>(action: () => Promise<T>): Promise<T> {
    try {
      return (await run(action)) as T;
    } catch (err) {
      if (isReverificationCancelledError(err)) throw new ApiError("We need to confirm it's you first.");
      throw err;
    }
  }

  return [
    <Modal
      key="confirm-identity"
      open={open}
      onClose={() => close("cancel")}
      title="Confirm it's you"
      description={way ? asks[way].hint : "One moment…"}
      width={440}
      className="max-md:top-auto"
      actions={
        <Button type="submit" form={formId} disabled={busy || !way || !value}>
          {busy ? "Please wait…" : "Continue"}
        </Button>
      }
    >
      <form id={formId} onSubmit={submit}>
        {way ? (
          <Input
            key={way}
            name={way}
            label={asks[way].label}
            type={way === "password" ? "password" : "text"}
            autoComplete={way === "password" ? "current-password" : "one-time-code"}
            {...(way === "password" ? {} : { inputMode: "numeric" as const })}
            value={value}
            onChange={(event) => setValue(event.currentTarget.value)}
            {...(error ? { error } : {})}
          />
        ) : error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>,
    guard,
  ];
}
