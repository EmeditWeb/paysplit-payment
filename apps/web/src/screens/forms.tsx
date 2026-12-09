"use client";

import { Button } from "@paysplit/ui";
import { useState } from "react";
import { RuleDestination } from "./mobile-rule-destination";
import { type Field, type FormContract, ScreenForm } from "./shared";

const categories = [
  "Emergency",
  "Savings",
  "Vacation",
  "Investment",
  "Food & Drinks",
  "Family Support",
  "Housing",
];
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
    label: "Employer name",
    placeholder: "e.g. Talent Nation",
    autoComplete: "organization",
  },
  { name: "monthlySalary", label: "Monthly salary (₦)", placeholder: "e.g. 850000", format: "money" },
  {
    name: "payday",
    label: "Expected payday",
    format: "integer",
    placeholder: "e.g. 28",
    hint: "Enter a day from 1 to 31.",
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

export function DestinationForm({
  kind,
  onAlternate,
  label = "Save",
  ...form
}: FormContract & { kind: "wallet" | "beneficiary"; label?: string; onAlternate?: () => void }) {
  const [target, setTarget] = useState(true);
  const fields =
    kind === "wallet" ? walletFields.filter((field) => field.name !== "target" || target) : recipientFields;
  return (
    <ScreenForm
      fields={fields}
      {...form}
      label={label}
      secondary={
        onAlternate ? (
          <Button variant="outline" onClick={onAlternate}>
            Create Rule
          </Button>
        ) : null
      }
    >
      {kind === "wallet" ? (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            className="size-4 accent-primary-600"
            type="checkbox"
            checked={!target}
            onChange={(event) => setTarget(!event.currentTarget.checked)}
          />
          No Targeted Amount
        </label>
      ) : null}
    </ScreenForm>
  );
}

export type RuleOptions = {
  wallets: readonly { id: string; name: string }[];
  beneficiaries: readonly { id: string; name: string }[];
};
export function RuleForm({
  wallets,
  beneficiaries,
  label = "Activate Split Rule",
  ...form
}: FormContract & RuleOptions & { label?: string }) {
  const [destinationType, setDestinationType] = useState<"wallet" | "beneficiary">("wallet");
  const [destinationId, setDestinationId] = useState("");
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
    "min-h-11 rounded-sm border border-border px-3 py-2 text-sm aria-pressed:border-primary-600 aria-pressed:bg-primary-50 focus-visible:outline-2 focus-visible:outline-primary-600";
  return (
    <ScreenForm
      fields={fields}
      {...form}
      onSubmit={(values) => {
        if (values.destinationId) form.onSubmit({ ...values, destinationType, condition, mode });
        else setDestinationError(destinationType === "wallet" ? "Select a wallet." : "Select a beneficiary.");
      }}
      label={label}
      renderField={(field) =>
        field.name === "destinationId" ? (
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
        ) : null
      }
    >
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
            Move to Wallet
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
            Send to Beneficiary
          </button>
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Allocation Method</legend>
        <div className="grid grid-cols-2 gap-2">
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
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Qualifying inflow
          <select
            className="h-11 rounded-sm border border-border bg-surface px-2"
            value={condition}
            onChange={(event) => setCondition(event.currentTarget.value)}
          >
            <option>Every eligible inflow</option>
            <option>Inflow above a minimum amount</option>
            <option>Inflow from a specific sender</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Execution mode
          <select
            className="h-11 rounded-sm border border-border bg-surface px-2"
            value={mode}
            onChange={(event) => setMode(event.currentTarget.value)}
          >
            <option>As money arrives</option>
            <option>Monthly target</option>
          </select>
        </label>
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
