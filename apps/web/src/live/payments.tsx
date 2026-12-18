"use client";

import { useAuth } from "@clerk/nextjs";
import { type Money, useLiveUpdates } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { useNotice } from "./notice";
import { PinCancelled, usePaymentPin } from "./payment-pin";
import { moneyApi } from "./split-api";

/** Normal test payments land in seconds. After this we stop saying "ongoing" and let the bell tell them. */
const patienceMs = 60_000;

type Payments = {
  /** A payment is on its way, so another one can't start yet. */
  ongoing: boolean;
  /** `received` is everything the member had been paid before this salary. */
  sendTestSalary: (money: Money, received: Money) => void;
  runRules: () => void;
};
const PaymentsContext = createContext<Payments | null>(null);

export function usePayments() {
  const payments = useContext(PaymentsContext);
  if (!payments) throw new Error("usePayments needs PaymentsProvider");
  return payments;
}

/**
 * Keeps the member's open pages up to date, and follows payments while they carry on using the app. A note in the corner
 * says "Payment ongoing" until it is done. It lives in the layout, so it stays when they open another page.
 */
export function PaymentsProvider({ children }: { children: ReactNode }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [notice, show] = useNotice("corner");
  const [ongoing, setOngoing] = useState(false);
  /** What had been received before the salary we are waiting for. null when we aren't waiting for one. */
  const before = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function finish(tone: "success" | "info" | "danger", title: string) {
    clearTimeout(timer.current);
    before.current = null;
    setOngoing(false);
    show({ tone, title });
  }
  const failed = (error: unknown) =>
    finish("danger", error instanceof Error ? error.message : "Something went wrong. Please try again.");

  async function checkArrived() {
    if (before.current === null) return;
    const { received } = await moneyApi.summary(await getToken());
    // Read again: another message may have finished it meanwhile.
    if (before.current !== null && received.amountMinor > before.current)
      finish("success", "Payment successful. Your salary arrived and your rules ran.");
  }
  useLiveUpdates(
    async () => moneyApi.realtime(await getToken()),
    () => void checkArrived().catch(() => {}),
  );

  const [pinDialog, withPin] = usePaymentPin();

  async function sendTestSalary(money: Money, received: Money) {
    setOngoing(true);
    show({ tone: "info", title: "Payment ongoing…", lasting: true });
    before.current = received.amountMinor;
    try {
      await moneyApi.testSalary(await getToken(), money);
    } catch (error) {
      return failed(error);
    }
    timer.current = setTimeout(async () => {
      await checkArrived().catch(() => {});
      if (before.current === null) return;
      finish("info", "Your payment is still on its way. We'll notify you when it arrives.");
    }, patienceMs);
  }

  async function runRules() {
    try {
      // The PIN window says "Checking…" until the API accepts the PIN, so nothing here claims a payment has started.
      await withPin(async (pin) => moneyApi.runNow(await getToken(), pin));
      finish("success", "Your rules ran. Bank transfers are on their way.");
      router.refresh();
    } catch (error) {
      if (error instanceof PinCancelled) return;
      // A wrong PIN stays in the PIN window and never gets here.
      failed(error);
    }
  }

  return (
    <PaymentsContext.Provider
      value={{
        ongoing,
        sendTestSalary: (money, received) => void sendTestSalary(money, received),
        runRules: () => void runRules(),
      }}
    >
      {children}
      {notice}
      {pinDialog}
    </PaymentsContext.Provider>
  );
}
