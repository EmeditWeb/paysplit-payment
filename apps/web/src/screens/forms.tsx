"use client";

import { destinationCategories as categories } from "@paysplit/contracts";
import { Button, Select } from "@paysplit/ui";
import { createContext, useContext, useRef, useState } from "react";
import { RuleDestination } from "./mobile-rule-destination";
import { type Field, type FormContract, FormFields, type FormValues, ScreenForm } from "./shared";

const bankNames = [
  "Access Bank",
  "First Bank",
  "GTBank",
  "Providus Bank",
  "United Bank for Africa",
  "Zenith Bank PLC",
];

export const incomeFields: Field[] = [
  {
    name: "employerName",
    fullWidth: true,
    label: "Employer name",
    placeholder: "e.g. Talent Nation",
    autoComplete: "organization",
  },
  { name: "monthlySalary", label: "Monthly salary (₦)", placeholder: "e.g. 850000", format: "money" },
  {
    name: "payday",
    label: "Expected payday",
    format: "dayOfMonth",
  },
];
const walletFields: Field[] = [
  { name: "name", label: "Wallet name", placeholder: "e.g. Children’s school fees" },
  { name: "category", label: "Select category", options: categories, placeholder: "Select category" },
  {
    name: "target",
    label: "Budget target amount (₦)",
    placeholder: "e.g. 1500000",
    format: "money",
    optional: true,
  },
  { name: "accentColor", label: "Accent color", options: ["Green", "Blue", "Purple"], initial: "Green" },
];
const recipientFields: Field[] = [
  { name: "bankName", label: "Bank name", options: bankNames, placeholder: "Choose a bank" },
  {
    name: "accountNumber",
    label: "Account number (10 digits)",
    placeholder: "e.g. 1234567890",
    pattern: "[0-9]{10}",
    maxLength: 10,
  },
  { name: "category", label: "Select category", options: categories, placeholder: "Select category" },
  {
    name: "narrative",
    label: "Payment narration / reference note",
    placeholder: "e.g. Payment for rent",
    optional: true,
  },
];

/** Puts saved values into a form's fields. */
export const withInitial = (fields: readonly Field[], initial: Record<string, string> = {}): Field[] =>
  fields.map((field) => {
    const value = initial[field.name];
    return value === undefined ? field : { ...field, initial: value };
  });

export type BankOptions = {
  /** Bank names to choose from. */
  banks?: readonly string[];
  /** In test mode, the account the bank lookup knows. Leave out when real accounts are checked. */
  testAccount?: { bankName: string; accountNumber: string } | undefined;
};

/**
 * Checks whose account a number is while the member types, like a bank app does. The live layer provides it; without
 * it the form works as before and the name is shown only before saving.
 */
export type AccountCheck = {
  onChange: (bankName: string, accountNumber: string) => void;
  /** The name found, shown in green under the account number. */
  name?: string | undefined;
  /** "Checking…" while looking. */
  hint?: string | undefined;
  error?: string | undefined;
};
export const AccountCheckContext = createContext<AccountCheck | null>(null);

export function DestinationForm({
  kind,
  onAlternate,
  label = "Save",
  initial,
  banks = bankNames,
  testAccount,
  ...form
}: FormContract &
  BankOptions & {
    kind: "wallet" | "beneficiary";
    label?: string;
    /** Saved values, when editing. */
    initial?: Record<string, string> | undefined;
    /** Submits the form to this instead: "save, then create its rule". */
    onAlternate?: (values: FormValues) => void;
  }) {
  const [target, setTarget] = useState(!initial || Boolean(initial.target));
  const [filled, setFilled] = useState<Record<string, string>>();
  const alternate = useRef(false);
  const check = useContext(AccountCheckContext);
  const accountCheck = kind === "beneficiary" ? check : null;
  const fields = withInitial(
    kind === "wallet"
      ? walletFields.filter((field) => field.name !== "target" || target)
      : recipientFields.map((field) =>
          field.name === "bankName"
            ? { ...field, options: banks }
            : field.name === "accountNumber" && accountCheck?.name
              ? { ...field, hint: accountCheck.name, hintTone: "success" as const }
              : field.name === "accountNumber" && accountCheck?.hint
                ? { ...field, hint: accountCheck.hint }
                : field,
        ),
    { ...initial, ...filled },
  );
  const errors =
    accountCheck?.error && !form.errors?.accountNumber
      ? { ...form.errors, accountNumber: accountCheck.error }
      : form.errors;
  return (
    // Tells the check what was typed; the form itself still owns the values.
    // biome-ignore lint/a11y/noStaticElementInteractions: it only listens to the fields inside.
    <div
      className="contents"
      onChange={(event) => {
        const element = (event.target as HTMLInputElement).form;
        if (!accountCheck || !element) return;
        const data = new FormData(element);
        accountCheck.onChange(String(data.get("bankName") ?? ""), String(data.get("accountNumber") ?? ""));
      }}
    >
      <ScreenForm
        key={filled ? "filled" : "empty"}
        twoColumns
        fields={fields}
        {...form}
        errors={errors}
        onSubmit={(values) => {
          const submit = alternate.current && onAlternate ? onAlternate : form.onSubmit;
          alternate.current = false;
          submit(values);
        }}
        label={label}
        secondary={
          onAlternate ? (
            <Button
              variant="outline"
              className="paysplit-create-rule-link"
              disabled={form.submitting}
              onClick={(event) => {
                const element = event.currentTarget.form;
                if (!element?.reportValidity()) return;
                alternate.current = true;
                element.requestSubmit();
              }}
            >
              Create Rule
            </Button>
          ) : null
        }
      >
        {kind === "wallet" ? (
          <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
            <input
              className="size-4 accent-primary-600"
              type="checkbox"
              checked={!target}
              onChange={(event) => setTarget(!event.currentTarget.checked)}
            />
            No Targeted Amount
          </label>
        ) : testAccount ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-700 sm:col-span-2">
            <p>PaySplit is in test mode, so real accounts won’t be found.</p>
            <Button
              variant="outline"
              disabled={form.submitting || Boolean(filled)}
              onClick={() => setFilled({ ...testAccount })}
            >
              Use test account
            </Button>
          </div>
        ) : null}
      </ScreenForm>
    </div>
  );
}

export type RuleOptions = {
  wallets: readonly { id: string; name: string }[];
  beneficiaries: readonly { id: string; name: string }[];
  /** The destination to start with, when the form was opened for one. */
  destination?: { type: "wallet" | "beneficiary"; id: string } | undefined;
};
export function RuleForm({
  wallets,
  beneficiaries,
  destination,
  label = "Activate Split Rule",
  ...form
}: FormContract & RuleOptions & { label?: string }) {
  const [destinationType, setDestinationType] = useState(destination?.type ?? "wallet");
  const [destinationId, setDestinationId] = useState(destination?.id ?? "");
  const [destinationError, setDestinationError] = useState("");
  const [allocation, setAllocation] = useState<"money" | "basisPoints">("money");
  const [condition, setCondition] = useState("Every eligible inflow");
  const [mode, setMode] = useState("As money arrives");
  const options = destinationType === "wallet" ? wallets : beneficiaries;
  const fields: Field[] = [
    { name: "name", label: "Rule name", placeholder: "e.g. Monthly rent" },
    { name: "destinationId", label: "Destination" },
    {
      name: allocation,
      label: allocation === "money" ? "Fixed amount (₦)" : "Percentage (%)",
      placeholder: allocation === "money" ? "e.g. 30000" : "e.g. 25",
      format: allocation,
    },
    {
      name: "priority",
      label: "Priority",
      options: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
      initial: "10",
      format: "integer",
    },
  ];
  if (condition === "Inflow above a minimum amount")
    fields.push({ name: "minimumAmount", label: "Minimum amount (₦)", format: "money" });
  if (condition === "Inflow from a specific sender")
    fields.push({ name: "senderName", label: "Sender name" });
  if (mode === "Monthly target")
    fields.push({ name: "monthlyTarget", label: "Monthly target (₦)", format: "money" });
  const toggle =
    "min-h-11 rounded-sm border border-border px-3 py-2 text-sm aria-pressed:border-charcoal aria-pressed:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600";
  const destinationChoices = (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Destination Type</legend>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={toggle}
          aria-pressed={destinationType === "wallet"}
          onClick={() => {
            if (destinationType !== "wallet") {
              setDestinationType("wallet");
              setDestinationId("");
              setDestinationError("");
            }
          }}
        >
          <span className="flex items-center justify-between gap-2 text-left">
            <span>
              <span className="block font-medium">Move to Wallet</span>
              <span className="hidden text-xs text-field-hint md:block">Internal budget or savings</span>
            </span>
            <span
              aria-hidden="true"
              className={`hidden size-4 shrink-0 rounded-full border md:block ${destinationType === "wallet" ? "border-charcoal bg-charcoal ring-2 ring-surface ring-inset" : "border-border"}`}
            />
          </span>
        </button>
        <button
          type="button"
          className={toggle}
          aria-pressed={destinationType === "beneficiary"}
          onClick={() => {
            if (destinationType !== "beneficiary") {
              setDestinationType("beneficiary");
              setDestinationId("");
              setDestinationError("");
            }
          }}
        >
          <span className="flex items-center justify-between gap-2 text-left">
            <span>
              <span className="block font-medium">Send to Beneficiary</span>
              <span className="hidden text-xs text-field-hint md:block">External bank payout</span>
            </span>
            <span
              aria-hidden="true"
              className={`hidden size-4 shrink-0 rounded-full border md:block ${destinationType === "beneficiary" ? "border-charcoal bg-charcoal ring-2 ring-surface ring-inset" : "border-border"}`}
            />
          </span>
        </button>
      </div>
    </fieldset>
  );
  const allocationChoices = (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Allocation Method &amp; Value</legend>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-50 p-1 md:inline-grid md:w-fit">
        <button
          type="button"
          className={toggle}
          aria-pressed={allocation === "money"}
          onClick={() => setAllocation("money")}
        >
          Fixed amount
        </button>
        <button
          type="button"
          className={toggle}
          aria-pressed={allocation === "basisPoints"}
          onClick={() => setAllocation("basisPoints")}
        >
          Percentage
        </button>
      </div>
    </fieldset>
  );
  return (
    <ScreenForm
      fields={fields}
      {...form}
      onSubmit={(values) => {
        if (values.destinationId) form.onSubmit({ ...values, destinationType, condition, mode });
        else setDestinationError(destinationType === "wallet" ? "Select a wallet." : "Select a beneficiary.");
      }}
      label={label}
      renderField={(field) => {
        if (field.name === "name") {
          return (
            <div className="grid gap-3 md:grid-cols-2">
              <FormFields
                fields={[field, ...fields.filter((item) => item.name === "priority")]}
                errors={form.errors}
              />
            </div>
          );
        }
        if (field.name === "priority") return false;
        if (field.name === "destinationId") {
          return (
            <>
              {destinationChoices}
              <RuleDestination
                type={destinationType}
                options={options}
                selected={destinationId}
                error={destinationError || form.errors?.destinationId}
                onSelect={(id) => {
                  setDestinationId(id);
                  setDestinationError("");
                }}
              />
            </>
          );
        }
        if (field.name === allocation) {
          return (
            <>
              {allocationChoices}
              <FormFields fields={[field]} errors={form.errors} />
            </>
          );
        }
        return null;
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Qualifying inflow"
          value={condition}
          options={[
            { value: "Every eligible inflow", label: "Every eligible inflow" },
            { value: "Inflow above a minimum amount", label: "Inflow above a minimum amount" },
            { value: "Inflow from a specific sender", label: "Inflow from a specific sender" },
          ]}
          onChange={(event) => setCondition(event.currentTarget.value)}
        />
        <Select
          label="Execution mode"
          value={mode}
          options={[
            { value: "As money arrives", label: "As money arrives" },
            { value: "Monthly target", label: "Monthly target" },
          ]}
          onChange={(event) => setMode(event.currentTarget.value)}
        />
      </div>
    </ScreenForm>
  );
}

export const bankFields: Field[] = [
  {
    name: "accountNumber",
    label: "Account number",
    pattern: "[0-9]{10}",
    maxLength: 10,
    placeholder: "e.g. 0123456789",
  },
  { name: "bankName", label: "Select your bank", options: bankNames, placeholder: "Select bank" },
];
export const paymentFields: Field[] = [
  {
    name: "cardNumber",
    label: "Card number",
    autoComplete: "cc-number",
    placeholder: "e.g. 1234 5678 9012 3456",
  },
  { name: "expiryDate", label: "Expiry date", autoComplete: "cc-exp", placeholder: "e.g. 06/27" },
  { name: "cardPin", label: "Card PIN", type: "password", maxLength: 4 },
  { name: "cvv", label: "CVV", autoComplete: "cc-csc", type: "password", maxLength: 4 },
];
