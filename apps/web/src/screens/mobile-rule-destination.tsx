"use client";

import { Button, EmptyState, Modal, Select } from "@paysplit/ui";
import Image from "next/image";
import { useId, useState } from "react";
import { focus } from "./shared";

type Option = { id: string; name: string; bankName?: string };

export function RuleDestination({
  type,
  options,
  selected,
  onSelect,
  error,
}: {
  type: "wallet" | "beneficiary";
  options: readonly Option[];
  selected: string;
  onSelect: (id: string) => void;
  error?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const descriptionId = useId();
  const label = type === "wallet" ? "Select wallet" : "Select beneficiary";
  const selectedOption = options.find(({ id }) => id === selected);
  return (
    <>
      <input type="hidden" name="destinationId" value={selectedOption?.id ?? ""} />
      <div className="hidden md:block">
        <Select
          label={label}
          placeholder="Choose a destination"
          value={selected}
          options={options.map(({ id, name }) => ({ label: name, value: id }))}
          onChange={(event) => onSelect(event.currentTarget.value)}
          {...(error ? { error } : {})}
        />
      </div>
      <div className="grid gap-1.5 md:hidden">
        <span className="text-sm font-medium text-field-label">{label} *</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={selectedOption ? `${label}: ${selectedOption.name}` : label}
          aria-describedby={error ? descriptionId : undefined}
          className={`flex min-h-[60px] w-full items-center justify-between gap-2 rounded-sm border bg-surface px-3.5 text-left text-base ${error ? "border-danger" : "border-field-border"} ${focus}`}
        >
          <span className="min-w-0 break-words">{selectedOption?.name ?? "Select"}</span>
          <Image src="/foundations/chevron.svg" alt="" width={24} height={24} unoptimized />
        </button>
        {error ? (
          <p id={descriptionId} className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={type === "wallet" ? "Choose Wallet" : "Choose Beneficiary"}
        headerImageSrc="/app-design/sheet-header.jpg"
      >
        {options.length ? (
          <ul className="grid gap-2">
            {options.map(({ id, name, bankName }) => (
              <li key={id}>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12 w-full justify-start border border-border bg-surface text-left text-charcoal"
                  onClick={() => {
                    onSelect(id);
                    setOpen(false);
                  }}
                >
                  <span className="min-w-0 break-words">
                    {name}
                    {bankName ? <span className="block text-xs text-gray-700">{bankName}</span> : null}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={type === "wallet" ? "No wallets yet" : "No saved beneficiary yet"} />
        )}
      </Modal>
    </>
  );
}
