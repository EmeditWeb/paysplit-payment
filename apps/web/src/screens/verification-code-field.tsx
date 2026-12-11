"use client";

import { Input } from "@paysplit/ui";
import { useState } from "react";

export function VerificationCodeField({ error }: { error: string | undefined }) {
  const [code, setCode] = useState("");
  // The box the next digit goes into.
  const [caret, setCaret] = useState(0);
  return (
    <div className="paysplit-auth-code relative">
      <div aria-hidden="true" className="grid grid-cols-6 gap-2 md:gap-3">
        {["first", "second", "third", "fourth", "fifth", "sixth"].map((position, index) => (
          <span
            key={position}
            data-active={index === Math.min(caret, 5)}
            className={`grid h-14 min-w-0 place-items-center rounded-sm border bg-surface text-xl font-semibold md:h-[60px] ${error ? "border-danger" : "border-field-border"}`}
          >
            {code[index] ?? ""}
          </span>
        ))}
      </div>
      <Input
        name="code"
        label="Verification code"
        required
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        value={code}
        placeholder="000000"
        onChange={(event) => {
          setCode(event.currentTarget.value.replace(/\D/g, ""));
          setCaret(event.currentTarget.selectionStart ?? event.currentTarget.value.length);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? code.length)}
        {...(error ? { error } : {})}
      />
    </div>
  );
}
