"use client";

import { Button, Input, Select } from "@paysplit/ui";
import { type FormEvent, useState } from "react";
import { type FormContract, focus } from "./shared";

const methods = [
  { label: "BVN", value: "BVN" },
  { label: "NIN", value: "NIN" },
];
export type KycIdentityMethod = "BVN" | "NIN";

export function KycNigeriaForm({
  initialMethod,
  errors,
  submitting,
  onSubmit,
  testNumbers,
}: FormContract & {
  initialMethod: KycIdentityMethod;
  /** Numbers that work in test mode. Leave out when real IDs are checked. */
  testNumbers?: Record<KycIdentityMethod, string> | undefined;
}) {
  const [method, setMethod] = useState(initialMethod);
  const [number, setNumber] = useState("");

  function chooseMethod(next: KycIdentityMethod) {
    setMethod(next);
    setNumber("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const identityNumber = data.get("identityNumber");
    if (typeof identityNumber === "string") onSubmit({ identityMethod: method, identityNumber });
  }

  return (
    <div className="paysplit-swap grid gap-3.5">
      <form className="grid gap-3.5" onSubmit={submit} aria-busy={submitting}>
        <fieldset aria-label="Select Identity Verification Method" className="hidden md:block">
          <legend className="mb-1.5 text-sm font-medium">Select Identity Verification Method</legend>
          <div className="flex w-fit flex-wrap gap-1 rounded-lg bg-gray-50 p-1">
            {(["BVN", "NIN"] as const).map((identifier) => (
              <button
                key={identifier}
                type="button"
                aria-pressed={method === identifier}
                onClick={() => chooseMethod(identifier)}
                className={`min-h-11 rounded-lg px-3 text-xs text-field-hint aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-charcoal ${focus}`}
              >
                {identifier === "BVN" ? "Bank Verification Number (BVN)" : "National ID (NIN)"}
              </button>
            ))}
          </div>
        </fieldset>
        <Select
          className="md:hidden"
          name="identityMethod"
          label="Select Identity Verification Method"
          options={methods}
          value={method}
          required
          {...(errors?.identityMethod ? { error: errors.identityMethod } : {})}
          onChange={(event) => chooseMethod(event.currentTarget.value === "NIN" ? "NIN" : "BVN")}
        />
        <Input
          key={method}
          name="identityNumber"
          label={`${method} number`}
          inputMode="numeric"
          pattern="[0-9]{11}"
          maxLength={11}
          value={number}
          onChange={(event) => setNumber(event.currentTarget.value)}
          placeholder={`Enter your 11-digit ${method}`}
          required
          {...(errors?.identityNumber ? { error: errors.identityNumber } : {})}
        />
        {testNumbers ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-700">
            <p>PaySplit is in test mode, so real {method}s won’t be found.</p>
            <Button variant="outline" disabled={submitting} onClick={() => setNumber(testNumbers[method])}>
              Use test {method}
            </Button>
          </div>
        ) : null}
        <Button type="submit" disabled={submitting} className="mt-1 w-full">
          {submitting ? "Submitting…" : `Verify ${method}`}
        </Button>
      </form>
      {method === "BVN" ? (
        <p className="rounded-sm bg-primary-50 p-3.5 text-sm text-gray-700">
          Dial *565*0# on your registered mobile number to check your BVN.
        </p>
      ) : null}
    </div>
  );
}
