"use client";

import { useAuth } from "@clerk/nextjs";
import { Button, Modal } from "@paysplit/ui";
import { type ClipboardEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { focus } from "@/screens/shared";
import { ApiError } from "./api";
import { useConfirmIdentity } from "./confirm-identity";
import { pinApi } from "./split-api";

/** Exactly four boxes, one digit each. Typing moves on, Backspace moves back, and a pasted PIN fills them all. */
export function PinBoxes({
  label,
  onComplete,
  disabled,
}: {
  label: string;
  onComplete: (pin: string) => void;
  disabled?: boolean;
}) {
  const [digits, setDigits] = useState(["", "", "", ""]);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  // Checking a PIN disables the boxes, which drops the cursor. After a wrong one, put it back in the first box.
  useEffect(() => {
    if (!disabled) boxes.current[0]?.focus();
  }, [disabled]);

  function fill(next: string[]) {
    setDigits(next);
    if (next.every(Boolean)) {
      onComplete(next.join(""));
      // Cleared for the next try, so a wrong PIN never has to be deleted by hand.
      setDigits(["", "", "", ""]);
      boxes.current[0]?.focus();
    }
  }

  function type(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    if (digit) boxes.current[index + 1]?.focus();
    fill(next);
  }

  function back(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Backspace" || digits[index]) return;
    const next = [...digits];
    next[index - 1] = "";
    setDigits(next);
    boxes.current[index - 1]?.focus();
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const pin = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (pin.length !== 4) return;
    event.preventDefault();
    fill(pin.split(""));
  }

  return (
    <fieldset className="grid justify-center gap-3" disabled={disabled}>
      <legend className="mb-3 w-full text-center text-sm font-medium">{label}</legend>
      <div className="flex justify-center gap-3">
        {digits.map((digit, index) => (
          <input
            // The four places never change order.
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed positions
            key={index}
            ref={(box) => {
              boxes.current[index] = box;
            }}
            aria-label={`Digit ${index + 1} of 4`}
            // Not type="password": browsers fill a saved account password into the first box, even with autofill off.
            type="text"
            data-1p-ignore
            data-lpignore="true"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={1}
            value={digit}
            onChange={(event) => type(index, event.target.value)}
            onKeyDown={(event) => back(index, event)}
            onPaste={paste}
            className={`size-14 rounded-xl border border-field-border bg-surface text-center text-2xl font-semibold [-webkit-text-security:disc] ${focus}`}
          />
        ))}
      </div>
    </fieldset>
  );
}

type Step = "enter" | "create" | "confirm";
type Waiting = {
  action: (pin: string) => Promise<unknown>;
  done: (value: unknown) => void;
  fail: (e: unknown) => void;
};

/** Thrown when the member closes the PIN window, so the caller can stop quietly. */
export class PinCancelled extends Error {}

const titles: Record<Step, string> = {
  enter: "Enter your payment PIN",
  create: "Create a payment PIN",
  confirm: "Confirm your payment PIN",
};

/**
 * Asks for the payment PIN before money leaves the account. A member without one creates it here, the first time,
 * after confirming their password. `withPin` runs the action with the PIN and settles when it succeeds, or rejects
 * with `PinCancelled` when the window is closed.
 */
export function usePaymentPin(
  onSaved?: () => void,
): [
  dialog: ReactNode,
  withPin: <T>(action: (pin: string) => Promise<T>) => Promise<T>,
  openSettings: () => void,
] {
  const { getToken } = useAuth();
  const [confirmIdentity, guard] = useConfirmIdentity();
  const waiting = useRef<Waiting | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);

  function close(how: "cancel" | { value: unknown }) {
    const current = waiting.current;
    waiting.current = null;
    setStep(null);
    setFirst("");
    setError("");
    setLocked(false);
    if (how === "cancel") current?.fail(new PinCancelled());
    else current?.done(how.value);
  }

  async function run(pin: string) {
    const current = waiting.current;
    if (!current) return;
    setBusy(true);
    setError("");
    try {
      close({ value: await current.action(pin) });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === "PAYMENT_PIN_NOT_SET") return setStep("create");
      if ((code === "PAYMENT_PIN_WRONG" || code === "PAYMENT_PIN_REQUIRED") && err instanceof ApiError)
        return setError(err.message);
      if (code === "PAYMENT_PIN_LOCKED" && err instanceof ApiError) {
        setLocked(true);
        return setError(err.message);
      }
      waiting.current = null;
      setStep(null);
      current.fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function save(pin: string) {
    if (step === "create") {
      setFirst(pin);
      setError("");
      return setStep("confirm");
    }
    if (pin !== first) {
      setError("The PINs didn't match. Create it again.");
      return setStep("create");
    }
    setBusy(true);
    try {
      // Asks for the password in its own window when the API wants it again, then saves.
      await guard(async () => pinApi.set(await getToken(), pin));
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiError ? err.message : "We couldn't save your PIN. Please try again.");
      return setStep("create");
    }
    setBusy(false);
    if (waiting.current) {
      setStep("enter");
      await run(pin);
    } else {
      close("cancel");
      onSaved?.();
    }
  }

  const withPin = <T,>(action: (pin: string) => Promise<T>) =>
    new Promise<T>((done, fail) => {
      waiting.current = { action, done: done as (value: unknown) => void, fail };
      setStep("enter");
    });

  const dialog = (
    <>
      <Modal
        open={step !== null}
        // Stays open while a PIN is being checked or saved, so a late answer can't land in a reopened window.
        onClose={() => {
          if (!busy) close("cancel");
        }}
        title={step ? titles[step] : ""}
        description={
          step === "enter"
            ? "It keeps your money safe if someone else gets into your account."
            : "4 digits you'll remember, not your birthday or 1234. You'll enter it before money leaves your account."
        }
      >
        <div className="grid gap-4">
          {step ? (
            <PinBoxes
              key={step}
              label={step === "confirm" ? "Type it once more" : "Your 4-digit PIN"}
              disabled={busy || locked}
              onComplete={(pin) => void (step === "enter" ? run(pin) : save(pin))}
            />
          ) : null}
          <p role="alert" aria-live="polite" className="min-h-5 text-center text-sm text-danger">
            {busy ? <span className="text-field-hint">Checking…</span> : error}
          </p>
          {step === "enter" ? (
            <Button
              variant="text"
              onClick={() => {
                setError("");
                setLocked(false);
                setStep("create");
              }}
            >
              Forgot PIN?
            </Button>
          ) : null}
        </div>
      </Modal>
      {confirmIdentity}
    </>
  );

  function openSettings() {
    setError("");
    setStep("create");
  }

  return [dialog, withPin, openSettings];
}
