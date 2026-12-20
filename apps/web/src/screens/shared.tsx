"use client";

import {
  Avatar,
  Brand,
  Button,
  buttonClass,
  Checkbox,
  EmptyState,
  groupAmount,
  Input,
  type Money,
  onAmountInput,
  ScrollReveal,
  Select,
  Toast,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { createContext, type FormEvent, Fragment, type ReactNode, useContext, useId } from "react";
import { DayField } from "./day-field";
import { MobileAppHeader, MobileAppNavigation, type MobileFrameOptions } from "./mobile-app-frame";
import { NotificationBell } from "./notification-bell";
import { ScreenLoading } from "./screen-loading";
import { ThemeToggle } from "./theme-toggle";

export type ScreenStatus = "default" | "loading" | "empty" | "error" | "success";
export type ScreenState = { status?: ScreenStatus; message?: string; onRetry?: () => void };
export type FormValues = Record<string, FormDataEntryValue | boolean | number | Money>;
export type FormContract = {
  onSubmit: (values: FormValues) => void;
  errors?: Record<string, string>;
  submitting: boolean;
};
export type Field = {
  name: string;
  label: string;
  placeholder?: string;
  type?: "email" | "password" | "tel" | "date" | "file" | "text" | "checkbox";
  format?: "money" | "basisPoints" | "integer" | "dayOfMonth";
  options?: readonly string[];
  initial?: string;
  optional?: boolean;
  fullWidth?: boolean;
  hint?: string;
  hintTone?: "success";
  autoComplete?: string;
  pattern?: string;
  maxLength?: number;
};
export const numberDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  month: "short",
  day: "numeric",
  year: "numeric",
});
export const formatDate = (iso: string) => numberDate.format(new Date(iso));
export const ngn = (amountMinor: number): Money => ({ amountMinor, currency: "NGN" });
export const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

// Moving money and exports stay locked until onboarding is complete. Setting things up is open to everyone.
// The signed-in member, as every member screen needs it: name and photo for the header, and whether
// money actions are locked because onboarding is incomplete.
export type MemberChrome = { name: string; avatarUrl: string | null; locked: boolean };
const MemberContext = createContext<MemberChrome>({ name: "", avatarUrl: null, locked: false });
export function MemberProvider({ value, children }: { value: MemberChrome; children: ReactNode }) {
  return <MemberContext value={value}>{children}</MemberContext>;
}
export const useMember = () => useContext(MemberContext);
const lockedHint = "Complete your account setup to use this";
/** Spread onto a gated Button: disables it, with a hint, while onboarding is incomplete. */
export function useGate() {
  return useMember().locked ? { disabled: true, title: lockedHint } : {};
}

export function ActionLink({
  href,
  children,
  outline = false,
}: {
  href: string;
  children: ReactNode;
  outline?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`${buttonClass({ variant: outline ? "outline" : "primary", size: "sm" })} text-center`}
    >
      {children}
    </Link>
  );
}

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/destinations", label: "Destinations" },
  { href: "/split-rules", label: "Split Rules" },
];

export function WebFrame({
  active,
  title,
  subtitle,
  actions,
  children,
  hero,
  onProfile,
  onNotifications,
  unread = 0,
  onSearch,
  mobile,
}: {
  active?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  hero?: ReactNode;
  onProfile?: () => void;
  onNotifications?: () => void;
  /** Notifications waiting, shown on the bell. */
  unread?: number;
  onSearch?: () => void;
  mobile?: MobileFrameOptions;
}) {
  const member = useMember();
  const firstName = member.name.trim().split(/\s+/)[0];
  const profileControl = `flex min-h-11 max-w-full items-center gap-2 rounded-sm border border-border bg-surface px-2 text-sm hover:bg-gray-50 ${focus}`;
  const utility = `grid size-11 shrink-0 place-items-center rounded-sm border border-border bg-surface hover:bg-gray-50 ${focus}`;
  return (
    <div className="paysplit-app-frame min-h-dvh bg-canvas text-charcoal">
      <header className="hidden border-b border-border bg-surface md:block">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[1fr_auto] items-center px-4 md:grid-cols-[1fr_auto_minmax(150px,1fr)] xl:px-9">
          <Link
            href="/dashboard"
            aria-label="PaySplit home"
            className={`col-start-1 row-start-1 inline-flex min-h-11 w-fit items-center ${focus}`}
          >
            <Brand />
          </Link>
          <nav
            aria-label="Main navigation"
            className="col-span-2 row-start-2 grid grid-cols-4 md:col-span-1 md:col-start-2 md:row-start-1 md:flex"
          >
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={active === href ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center border-b-2 px-1 text-center text-xs leading-4 md:h-[63px] md:px-2 md:text-sm xl:px-3 ${focus} ${active === href ? "border-primary-500 font-semibold" : "border-transparent hover:bg-gray-50"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 py-1 md:col-start-3">
            {onSearch ? (
              <button className={utility} onClick={onSearch} type="button" aria-label="Search">
                <Image src="/foundations/search.svg" alt="" width={20} height={20} unoptimized />
              </button>
            ) : (
              <Link href="/transactions" className={utility} aria-label="Search transactions">
                <Image src="/foundations/search.svg" alt="" width={20} height={20} unoptimized />
              </Link>
            )}
            {onNotifications ? (
              <NotificationBell
                unread={unread}
                icon="/foundations/bell.svg"
                size={20}
                className={utility}
                onClick={onNotifications}
              />
            ) : null}
            <ThemeToggle />
            {onProfile ? (
              <button
                data-guide-anchor="desktop-profile"
                onClick={onProfile}
                type="button"
                className={profileControl}
                aria-label="Profile"
              >
                <Avatar src={member.avatarUrl} name={member.name} size={23} />
                {firstName ? <span className="hidden max-w-24 truncate lg:block">{firstName}</span> : null}
              </button>
            ) : (
              <Link href="/settings" className={profileControl} aria-label="Profile and settings">
                <Avatar src={member.avatarUrl} name={member.name} size={23} />
                {firstName ? <span className="hidden max-w-24 truncate lg:block">{firstName}</span> : null}
              </Link>
            )}
          </div>
        </div>
      </header>
      <MobileAppHeader
        member={member}
        title={title}
        mobile={mobile}
        actions={actions}
        onProfile={onProfile}
        onNotifications={onNotifications}
        unread={unread}
      />
      <main
        className={`mx-auto max-w-[1600px] px-4 pt-2.5 md:pt-0 md:pb-12 xl:px-9 ${mobile?.hideNavigation ? "pb-6" : "paysplit-app-main"}`}
      >
        <div
          className={
            hero
              ? "relative isolate -mx-4 mb-4 hidden flex-wrap content-end items-end justify-between gap-3 overflow-hidden bg-black px-4 py-4 text-white md:flex md:min-h-[341px] xl:-mx-9 xl:px-9"
              : "hidden min-h-[100px] flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 md:flex"
          }
        >
          {hero}
          <div
            key={title}
            className={
              hero ? "paysplit-page-enter relative z-10 min-w-0" : "paysplit-page-enter min-w-0 leading-tight"
            }
          >
            <h1
              className={
                hero ? "text-2xl font-semibold break-words lg:text-4xl" : "text-2xl font-semibold break-words"
              }
            >
              {title}
            </h1>
            {subtitle ? (
              <div className={hero ? "mt-2 text-sm text-white" : "mt-1 text-sm text-gray-700"}>
                {subtitle}
              </div>
            ) : (
              <p className="mt-1 text-sm text-gray-700">
                <Link
                  href="/dashboard"
                  className={`inline-flex min-h-11 -my-3 items-center text-primary-700 ${focus}`}
                >
                  Dashboard
                </Link>{" "}
                / {title}
              </p>
            )}
          </div>
          {actions ? (
            <div className="paysplit-page-enter relative z-10 flex flex-wrap items-center gap-2">
              {actions}
            </div>
          ) : null}
        </div>
        {children}
      </main>
      {mobile?.hideNavigation ? null : <MobileAppNavigation active={active} />}
    </div>
  );
}

export function Panel({
  title,
  actions,
  children,
  className = "",
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ScrollReveal
      className={`min-w-0 rounded-[20px] border border-border bg-surface p-4 sm:p-5 ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 md:mb-2">
        <h2 className="min-w-0 text-base font-semibold break-words">{title}</h2>
        {actions}
      </div>
      {children}
    </ScrollReveal>
  );
}

export function ScreenContent({
  status = "default",
  message,
  onRetry,
  emptyTitle = "Nothing here yet",
  mobileSuccess,
  children,
}: ScreenState & { emptyTitle?: string; children: ReactNode; mobileSuccess?: ReactNode }) {
  if (status === "loading") return <ScreenLoading />;
  if (status === "error")
    return (
      <EmptyState
        illustration={null}
        title="Something went wrong"
        description={message ?? "Please try again."}
        action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
      />
    );
  if (status === "empty")
    return <EmptyState title={emptyTitle} {...(message ? { description: message } : {})} />;
  return (
    <>
      {status === "success" ? (
        <div className={`mb-4 ${mobileSuccess ? "hidden md:block" : ""}`}>
          <Toast tone="success" title={message ?? "Changes saved"} />
        </div>
      ) : null}
      {children}
      {status === "success" ? mobileSuccess : null}
    </>
  );
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  guideAnchor,
}: {
  items: readonly { key: T; label: string; guideAnchor?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  guideAnchor?: string;
}) {
  return (
    <fieldset
      aria-label={label}
      data-guide-anchor={guideAnchor}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-sm border border-border bg-gray-50 p-1"
    >
      {items.map((item) => (
        <button
          key={item.key}
          data-guide-anchor={item.guideAnchor}
          type="button"
          aria-pressed={item.key === value}
          onClick={() => onChange(item.key)}
          className={`paysplit-press min-h-11 min-w-11 rounded-lg px-3 text-sm transition-colors ${focus} ${item.key === value ? "bg-surface font-medium text-primary-800 shadow-xs" : "text-gray-700 hover:bg-surface"}`}
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}

export function Details({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border">
      {items.map(({ label, value }) => (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3 py-3 text-sm" key={label}>
          <dt className="text-gray-700">{label}</dt>
          <dd className="text-right font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function decimalMinor(value: string): number {
  const [whole = "0", fraction = ""] = value.replaceAll(",", "").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function FormFields({
  fields,
  errors,
  renderField,
}: {
  fields: readonly Field[];
  errors?: Record<string, string> | undefined;
  renderField?: ((field: Field) => ReactNode) | undefined;
}) {
  return (
    <>
      {fields.map((field) => {
        const custom = renderField?.(field);
        if (custom != null) return <Fragment key={field.name}>{custom}</Fragment>;
        const error = errors?.[field.name];
        const common = {
          name: field.name,
          label: field.label,
          required: !field.optional,
          ...(field.fullWidth ? { className: "sm:col-span-2" } : {}),
          ...(error ? { error } : {}),
          ...(field.hint ? { hint: field.hint } : {}),
          ...(field.hintTone ? { hintTone: field.hintTone } : {}),
        };
        if (field.type === "checkbox")
          return (
            <Checkbox
              key={field.name}
              {...common}
              required={false}
              defaultChecked={field.initial === "true"}
            />
          );
        if (field.format === "dayOfMonth")
          return <DayField key={field.name} {...common} initial={field.initial} />;
        if (field.options)
          return (
            <Select
              key={field.name}
              {...common}
              options={field.options.map((option) => ({ value: option, label: option }))}
              {...(field.placeholder ? { placeholder: field.placeholder } : {})}
              {...(field.initial ? { defaultValue: field.initial } : {})}
            />
          );
        return (
          <Input
            key={field.name}
            {...common}
            type={field.type ?? "text"}
            {...(field.placeholder ? { placeholder: field.placeholder } : {})}
            {...(field.initial
              ? { defaultValue: field.format === "money" ? groupAmount(field.initial) : field.initial }
              : {})}
            {...(field.format === "money" ? { onInput: onAmountInput } : {})}
            {...(field.autoComplete ? { autoComplete: field.autoComplete } : {})}
            {...(field.maxLength ? { maxLength: field.maxLength } : {})}
            {...(field.type === "file" ? { accept: "image/png,image/jpeg" } : {})}
            {...(field.format
              ? {
                  inputMode: field.format === "integer" ? "numeric" : "decimal",
                  pattern:
                    field.format === "integer"
                      ? "[0-9]+"
                      : field.format === "money"
                        ? "[0-9]{1,3}(,?[0-9]{3})*([.][0-9]{1,2})?"
                        : "[0-9]+([.][0-9]{1,2})?",
                }
              : field.pattern
                ? { pattern: field.pattern }
                : {})}
          />
        );
      })}
    </>
  );
}

export function ScreenForm({
  fields,
  errors,
  submitting,
  onSubmit,
  label,
  children,
  secondary,
  formId,
  twoColumns,
  renderField,
  mobileLabel,
}: FormContract & {
  fields: readonly Field[];
  label?: string;
  mobileLabel?: string | undefined;
  children?: ReactNode;
  secondary?: ReactNode;
  formId?: string;
  twoColumns?: boolean;
  renderField?: (field: Field) => ReactNode;
}) {
  const id = useId();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: FormValues = {};
    for (const field of fields) {
      const value = data.get(field.name);
      if (field.type === "checkbox") values[field.name] = value !== null;
      else if (value !== null && value !== "") {
        if (typeof value === "string" && field.format === "money")
          values[field.name] = ngn(decimalMinor(value));
        else if (typeof value === "string" && field.format === "basisPoints")
          values[field.name] = decimalMinor(value);
        else if (typeof value === "string" && (field.format === "integer" || field.format === "dayOfMonth"))
          values[field.name] = Number(value);
        else values[field.name] = value;
      }
    }
    onSubmit(values);
  }
  return (
    <form
      id={formId ?? id}
      className={twoColumns ? "paysplit-swap grid gap-4 sm:grid-cols-2" : "paysplit-swap grid gap-4"}
      onSubmit={submit}
      aria-busy={submitting}
    >
      <FormFields fields={fields} errors={errors} renderField={renderField} />
      {children}
      {label ? (
        <div className={twoColumns ? "mt-2 flex flex-wrap gap-2 sm:col-span-2" : "mt-2 flex flex-wrap gap-2"}>
          {secondary}
          <Button disabled={submitting} type="submit" className={secondary ? "grow" : "h-[60px] w-full"}>
            {submitting ? (
              "Submitting…"
            ) : mobileLabel ? (
              <>
                <span className="md:hidden">{mobileLabel}</span>
                <span className="hidden md:inline">{label}</span>
              </>
            ) : (
              label
            )}
          </Button>
        </div>
      ) : (
        secondary
      )}
    </form>
  );
}
