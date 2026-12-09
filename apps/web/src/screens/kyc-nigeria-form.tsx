"use client";

import { Button, Input, Select } from "@paysplit/ui";
import { type FormEvent, useState } from "react";
import type { FormContract } from "./shared";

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
}: FormContract & { initialMethod: KycIdentityMethod }) {
  const [method, setMethod] = useState(initialMethod);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const identityNumber = data.get("identityNumber");
    if (typeof identityNumber === "string") onSubmit({ identityMethod: method, identityNumber });
  }

  return (
    <div className="paysplit-swap grid gap-3.5">
      <form className="grid gap-3.5" onSubmit={submit} aria-busy={submitting}>
        <Select
          name="identityMethod"
          label="Select Identity Verification Method"
          options={methods}
          value={method}
          required
          {...(errors?.identityMethod ? { error: errors.identityMethod } : {})}
          onChange={(event) => setMethod(event.currentTarget.value === "NIN" ? "NIN" : "BVN")}
        />
        <Input
          key={method}
          name="identityNumber"
          label={`${method} number`}
          inputMode="numeric"
          pattern="[0-9]{11}"
          maxLength={11}
          placeholder={`Enter your 11-digit ${method}`}
          required
          {...(errors?.identityNumber ? { error: errors.identityNumber } : {})}
        />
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
