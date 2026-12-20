"use client";

import Image from "next/image";
import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useId, useState } from "react";

type FieldDetails = {
  label: string;
  hint?: string;
  /** "success" shows the hint in green, as for a confirmed account name. */
  hintTone?: "success";
  error?: string;
};

const controlClass =
  "h-[60px] min-w-0 w-full rounded-sm border bg-surface px-3.5 text-base text-charcoal outline-offset-2 placeholder:text-field-placeholder focus-visible:outline-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-700";

function FieldLabel({ id, label, required }: { id: string; label: string; required?: boolean | undefined }) {
  return (
    <label htmlFor={id} className="text-sm leading-5 font-medium text-field-label">
      {label}
      {required ? <span aria-hidden="true"> *</span> : null}
    </label>
  );
}

function FieldMessage({
  id,
  error,
  hint,
  hintTone,
}: Pick<FieldDetails, "error" | "hint" | "hintTone"> & { id: string }) {
  if (!error && !hint) return null;
  return (
    <span
      id={id}
      aria-live="polite"
      className={`block text-sm leading-5 ${error ? "text-danger" : hintTone === "success" ? "font-semibold text-success" : "text-field-hint"}`}
    >
      {error || hint}
    </span>
  );
}

export type InputProps = InputHTMLAttributes<HTMLInputElement> &
  FieldDetails & {
    startAdornment?: ReactNode;
  };

export function Input({
  label,
  hint,
  hintTone,
  error,
  startAdornment,
  className,
  type = "text",
  id,
  ...props
}: InputProps) {
  const autoId = useId();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const fieldId = id ?? autoId;
  const descriptionId = `${fieldId}-message`;
  const isPassword = type === "password";
  const description = [props["aria-describedby"], hint || error ? descriptionId : undefined]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${className ?? ""}`}>
      <FieldLabel id={fieldId} label={label} required={props.required} />
      <div className="relative min-w-0">
        {startAdornment ? (
          <span className="pointer-events-none absolute inset-y-0 left-3.5 grid w-6 place-items-center">
            {startAdornment}
          </span>
        ) : null}
        <input
          {...props}
          id={fieldId}
          type={isPassword && passwordVisible ? "text" : type}
          aria-describedby={description || undefined}
          aria-invalid={error ? true : props["aria-invalid"]}
          className={`${controlClass} ${error ? "border-danger" : "border-field-border"} ${startAdornment ? "pl-12" : ""} ${isPassword ? "pr-[52px]" : ""}`}
        />
        {isPassword ? (
          <button
            type="button"
            disabled={props.disabled}
            className="absolute top-2 right-1 grid size-11 place-items-center rounded-sm focus-visible:outline-2 focus-visible:outline-primary-600"
            aria-label={passwordVisible ? "Hide password" : "Show password"}
            aria-controls={fieldId}
            onClick={() => setPasswordVisible(!passwordVisible)}
          >
            <Image src="/foundations/eye.svg" alt="" width={24} height={24} unoptimized />
          </button>
        ) : null}
      </div>
      <FieldMessage id={descriptionId} {...(error ? { error } : hint ? { hint, hintTone } : {})} />
    </div>
  );
}

export type SelectOption = { value: string; label: string; disabled?: boolean };
export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "children" | "multiple" | "size"> &
  FieldDetails & {
    options: readonly SelectOption[];
    placeholder?: string;
  };

export function Select({
  label,
  hint,
  hintTone: _tone,
  error,
  options,
  placeholder,
  className,
  id,
  ...props
}: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const descriptionId = `${fieldId}-message`;
  const description = [props["aria-describedby"], hint || error ? descriptionId : undefined]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={`grid min-w-0 content-start gap-1.5 ${className ?? ""}`}>
      <FieldLabel id={fieldId} label={label} required={props.required} />
      <div className="relative min-w-0">
        <select
          {...props}
          defaultValue={
            props.value === undefined ? (props.defaultValue ?? (placeholder ? "" : undefined)) : undefined
          }
          id={fieldId}
          aria-describedby={description || undefined}
          aria-invalid={error ? true : props["aria-invalid"]}
          className={`${controlClass} paysplit-select appearance-none pr-12 ${error ? "border-danger" : "border-field-border"} has-[option:disabled:checked]:text-field-placeholder`}
        >
          {placeholder ? (
            <option disabled value="">
              {placeholder}
            </option>
          ) : null}
          {options.map(({ value, label, disabled }) => (
            <option key={value} value={value} disabled={disabled}>
              {label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-3.5 grid place-items-center">
          <Image src="/foundations/chevron.svg" alt="" width={24} height={24} unoptimized />
        </span>
      </div>
      <FieldMessage id={descriptionId} {...(error ? { error } : hint ? { hint } : {})} />
    </div>
  );
}

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children" | "size"> & {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  indeterminate?: boolean;
};

export function Checkbox({
  label,
  hideLabel,
  hint,
  error,
  indeterminate,
  id,
  className,
  ...props
}: CheckboxProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const description = [props["aria-describedby"], hint || error ? `${fieldId}-message` : undefined]
    .filter(Boolean)
    .join(" ");
  return (
    <label
      className={`inline-flex min-h-11 min-w-11 max-w-full items-center gap-2 text-sm text-field-label ${hideLabel ? "justify-center" : ""} ${props.disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${className ?? ""}`}
    >
      <input
        {...props}
        ref={(node) => {
          if (node) node.indeterminate = Boolean(indeterminate);
        }}
        id={fieldId}
        type="checkbox"
        aria-describedby={description || undefined}
        aria-invalid={error ? true : props["aria-invalid"]}
        className="size-4 shrink-0 accent-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      />
      <span className={hideLabel ? "sr-only" : "min-w-0"}>
        <span className="font-medium">{label}</span>
        <FieldMessage id={`${fieldId}-message`} {...(error ? { error } : hint ? { hint } : {})} />
      </span>
    </label>
  );
}
