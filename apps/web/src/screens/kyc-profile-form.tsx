"use client";

import { Button, Input, Select } from "@paysplit/ui";
import Image from "next/image";
import { type FormEvent, useId, useState } from "react";
import styles from "./kyc.module.css";
import type { FormContract } from "./shared";

const countries = [
  { name: "Nigeria", flag: "ng", code: "234", digits: 10, trunk: "0", example: "803 456 7890" },
  { name: "Ghana", flag: "gh", code: "233", digits: 9, trunk: "0", example: "24 123 4567" },
  { name: "United Kingdom", flag: "gb", code: "44", digits: 10, trunk: "0", example: "7700 900123" },
  { name: "United States", flag: "us", code: "1", digits: 10, trunk: "1", example: "202 555 0123" },
];
const countryOptions = [
  ...countries.map(({ name }) => ({ label: name, value: name })),
  { label: "Other", value: "Other" },
];

export function KycProfileForm({ onSubmit, errors, submitting }: FormContract) {
  const [country, setCountry] = useState("Nigeria");
  const [phoneError, setPhoneError] = useState("");
  const prefixId = useId();
  const region = countries.find(({ name }) => name === country);
  const prefix = region ? `+${region.code}` : "+";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = String(data.get("phoneNumber") ?? "").trim();
    const code = region?.code ?? String(data.get("dialingCode") ?? "");
    let number = input.replace(/\D/g, "");
    if (input.startsWith("+")) {
      if (!number.startsWith(code)) {
        setPhoneError(`Use +${code} for this country or select a different country.`);
        return;
      }
      number = number.slice(code.length);
    }
    if (region && number.length === region.digits + 1 && number.startsWith(region.trunk)) {
      number = number.slice(1);
    }
    if (region ? number.length !== region.digits : number.length < 4 || number.length + code.length > 15) {
      setPhoneError(
        region ? `Enter the ${region.digits} digits after ${prefix}.` : "Enter a valid mobile phone number.",
      );
      return;
    }
    setPhoneError("");
    onSubmit({ country, phoneNumber: `+${code}${number}` });
  }

  const phoneMessage = phoneError || errors?.phoneNumber;
  return (
    <form className="paysplit-swap grid gap-3.5" onSubmit={submit} aria-busy={submitting}>
      <div className={region ? styles.countryWithFlag : ""}>
        <Select
          name="country"
          label="Country"
          value={country}
          required
          options={countryOptions}
          {...(errors?.country ? { error: errors.country } : {})}
          onChange={(event) => {
            setCountry(event.currentTarget.value);
            setPhoneError("");
          }}
        />
        {region ? (
          <Image src={`/screens/flags/${region.flag}.svg`} alt="" width={24} height={16} unoptimized />
        ) : null}
      </div>
      {region ? null : (
        <Input
          name="dialingCode"
          label="Country dialing code"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-country-code"
          maxLength={3}
          pattern="[1-9][0-9]{0,2}"
          placeholder="Enter the code without +"
          required
          onChange={() => setPhoneError("")}
        />
      )}
      <Input
        name="phoneNumber"
        label="Mobile Phone Number"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={region?.example ?? "Enter your mobile number"}
        required
        className={region ? styles.phoneWithCode : undefined}
        {...(phoneMessage ? { error: phoneMessage } : {})}
        {...(region
          ? {
              "aria-describedby": prefixId,
              startAdornment: (
                <span id={prefixId} className="font-medium whitespace-nowrap text-field-hint">
                  {prefix}
                </span>
              ),
            }
          : {})}
        onChange={() => setPhoneError("")}
      />
      <Button disabled={submitting} type="submit" className="mt-1 w-full">
        {submitting ? "Submitting…" : "Continue"}
      </Button>
    </form>
  );
}
