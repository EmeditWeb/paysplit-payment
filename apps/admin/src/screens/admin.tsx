"use client";

import {
  Avatar,
  Brand,
  Button,
  Checkbox,
  type CursorPage,
  DataTable,
  EmptyState,
  formatMoney,
  formatPercent,
  Input,
  Modal,
  type Money,
  ScrollReveal,
  Skeleton,
  StatusBadge,
  type TableColumn,
  Toast,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { createContext, type FormEvent, type ReactNode, useContext } from "react";
import type { Activity, Employee } from "./types";

export type Status = "default" | "loading" | "empty" | "error" | "success";
export type State = { status: Status; message?: string; onRetry: () => void };
const currencyDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const date = (value: string) => currencyDate.format(new Date(value));
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
const links = [
  { href: "/", label: "Overview" },
  { href: "/users", label: "Manage Users" },
  { href: "/settings", label: "Settings" },
];
export type Summary = { total: number; verified: number; pending: number; paid: Money };

/** The signed-in staff member, shown in the header and on the settings page. */
export type Staff = { name: string; avatarUrl: string | null; roleLabel: string };
const StaffContext = createContext<Staff>({ name: "", avatarUrl: null, roleLabel: "" });
export function StaffProvider({ value, children }: { value: Staff; children: ReactNode }) {
  return <StaffContext value={value}>{children}</StaffContext>;
}

function Frame({
  active,
  title,
  children,
  subtitle,
}: {
  active: string;
  title: string;
  children: ReactNode;
  subtitle?: string;
}) {
  const staff = useContext(StaffContext);
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-border bg-white">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[1fr_auto] items-center px-4 md:grid-cols-[1fr_auto_1fr] xl:px-9">
          <Link
            className={`col-start-1 row-start-1 inline-flex min-h-11 w-fit items-center ${focus}`}
            href="/"
            aria-label="PaySplit admin home"
          >
            <Brand />
          </Link>
          <nav
            aria-label="Admin navigation"
            className="col-span-2 row-start-2 grid grid-cols-3 md:col-span-1 md:col-start-2 md:row-start-1 md:flex"
          >
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === active ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center border-b-2 px-2 text-center text-sm md:h-[63px] md:px-3 ${focus} ${href === active ? "border-primary-500 font-semibold" : "border-transparent hover:bg-gray-50"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/settings"
            className={`col-start-2 row-start-1 flex min-h-11 items-center gap-2 justify-self-end rounded-sm border border-border px-3 text-sm md:col-start-3 ${focus}`}
          >
            <Avatar src={staff.avatarUrl} name={staff.name} size={23} />
            {staff.name.split(" ")[0]}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 pb-12 xl:px-9">
        <div key={title} className="paysplit-page-enter grid min-h-[100px] content-center gap-2 py-5">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-gray-700">{subtitle ?? `Overview / ${title}`}</p>
        </div>
        {children}
      </main>
    </div>
  );
}

function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <ScrollReveal className="min-w-0 rounded-[20px] border border-border bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </ScrollReveal>
  );
}
function Content({ status, onRetry, message, children }: State & { children: ReactNode }) {
  if (status === "loading")
    return (
      <div className="grid gap-4" role="status" aria-label="Loading">
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );
  if (status === "empty") return <EmptyState title="Nothing to display yet" />;
  if (status === "error")
    return (
      <EmptyState
        illustration={null}
        title="Unable to load this view"
        description={message ?? "Please try again."}
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    );
  return (
    <>
      {status === "success" ? (
        <div className="mb-4">
          <Toast tone="success" title={message ?? "Changes saved"} />
        </div>
      ) : null}
      {children}
    </>
  );
}
function Details({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border">
      {items.map((item) => (
        <div key={item.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-3 py-3 text-sm">
          <dt className="text-gray-700">{item.label}</dt>
          <dd className="text-right font-medium break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <fieldset
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-sm border border-border bg-gray-50 p-1"
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === value}
          onClick={() => onChange(item.key)}
          className={`paysplit-press min-h-11 min-w-11 rounded-lg px-3 text-sm transition-colors ${focus} ${item.key === value ? "bg-white font-medium text-primary-800 shadow-xs" : "text-gray-700 hover:bg-white"}`}
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}
function Stats({ summary, includePaid }: { summary: Summary; includePaid?: boolean }) {
  const totals = [
    { label: "Total Users", value: summary.total, detail: "Enrolled Employees" },
    { label: "Verified Users", value: summary.verified, detail: "KYC complete" },
    { label: "Pending Verification", value: summary.pending, detail: "Pending compliance ID review" },
  ];
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${includePaid ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {totals.map((item) => (
        <div key={item.label} className="min-h-36 rounded-[20px] bg-primary-50 p-5">
          <p>{item.label}</p>
          <p className="mt-3 text-3xl font-semibold">{item.value}</p>
          <p className="mt-2 text-sm text-gray-700">{item.detail}</p>
        </div>
      ))}
      {includePaid ? (
        <div className="min-h-36 rounded-[20px] bg-success-bg p-5">
          <p>Total Salary Paid</p>
          <p className="mt-3 break-words text-2xl font-semibold">{formatMoney(summary.paid)}</p>
          <p className="mt-2 text-sm text-gray-700">Disbursed to employees</p>
        </div>
      ) : null}
    </div>
  );
}

const tones = { verified: "success", pending: "pending", unverified: "neutral" } as const;
const firstColumns: TableColumn<Employee>[] = [
  {
    key: "employee",
    label: "Employee",
    primary: true,
    render: ({ name, email, id }) => (
      <div>
        <Link className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`} href={`/users/${id}`}>
          {name}
        </Link>
        <p className="text-xs font-normal text-gray-700">{email}</p>
      </div>
    ),
  },
  {
    key: "verification",
    label: "KYC Verification",
    render: ({ verification }) => (
      <StatusBadge tone={tones[verification]}>
        <span className="capitalize">{verification}</span>
      </StatusBadge>
    ),
  },
  { key: "date", label: "Date Joined", render: ({ createdAt }) => date(createdAt) },
];
const activityColumns: TableColumn<Activity>[] = [
  { key: "reference", label: "Reference", render: ({ reference }) => reference },
  { key: "destination", label: "Destination", render: ({ destination }) => destination },
  { key: "category", label: "Category", render: ({ category }) => category },
  { key: "date", label: "Date", render: ({ createdAt }) => date(createdAt) },
  {
    key: "status",
    label: "Status",
    render: ({ status }) => (
      <StatusBadge tone={status === "failed" ? "danger" : status}>
        <span className="capitalize">{status}</span>
      </StatusBadge>
    ),
  },
  { key: "money", label: "Amount", render: ({ money }) => formatMoney(money) },
];
export function AdminOverview({
  greeting,
  name,
  createdAt,
  summary,
  users,
  activity,
  ...state
}: State & {
  greeting: string;
  name: string;
  createdAt: string;
  summary: Summary;
  users: CursorPage<Employee>;
  activity: CursorPage<Activity>;
}) {
  return (
    <Frame active="/" title={`${greeting}, ${name}!`} subtitle={date(createdAt)}>
      <Content {...state}>
        <div className="grid gap-5">
          <Stats summary={summary} includePaid />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Panel
              title="Recent Users"
              actions={
                <Link
                  href="/users"
                  className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
                >
                  View Full List
                </Link>
              }
            >
              <DataTable label="Recent users" columns={firstColumns} rows={users} />
            </Panel>
            <Panel title="Recent Salary Payment">
              <Details
                items={activity.data.map((row) => ({ label: row.reference, value: formatMoney(row.money) }))}
              />
              {!activity.data.length ? <EmptyState title="No test runs yet" /> : null}
            </Panel>
          </div>
        </div>
      </Content>
    </Frame>
  );
}

const userFilters = [
  { key: "all", label: "All" },
  { key: "verified", label: "Verified" },
  { key: "unverified", label: "Unverified" },
] as const;
export type UserFilter = (typeof userFilters)[number]["key"];
type UserScreenProps = State & {
  users: CursorPage<Employee>;
  summary: Summary;
  filter: UserFilter;
  query: string;
  selected: Employee | null;
  submitting: boolean;
  errors?: Record<string, string>;
  onQuery: (query: string) => void;
  onFilter: (filter: UserFilter) => void;
  onPay: (id: string, money: Money) => void;
  onSelect: (id: string | null) => void;
  onLoadMore: () => void;
};
export function AdminUsers({
  users,
  summary,
  filter,
  query,
  selected,
  onQuery,
  onFilter,
  onPay,
  onSelect,
  onLoadMore,
  submitting,
  errors,
  ...state
}: UserScreenProps) {
  const columns: TableColumn<Employee>[] = [
    ...firstColumns,
    {
      key: "salaryAccount",
      label: "Salary Account",
      render: ({ salaryAccount }) =>
        salaryAccount ? (
          <>
            <p>{salaryAccount.bankName}</p>
            <p className="text-xs text-gray-700">••••••{salaryAccount.lastFour}</p>
          </>
        ) : (
          "Pending"
        ),
    },
    { key: "country", label: "Country", render: ({ country }) => country },
    { key: "paid", label: "Total Amount Paid", render: ({ paid }) => formatMoney(paid) },
    { key: "payday", label: "Pay Date", render: ({ payday }) => payday },
    { key: "salary", label: "Salary Amount", render: ({ salary }) => formatMoney(salary) },
    {
      key: "action",
      label: "Action",
      render: ({ id, verification, salaryAccount }) => (
        <Button
          size="sm"
          variant="outline"
          disabled={verification !== "verified" || !salaryAccount}
          onClick={() => onSelect(id)}
        >
          Pay salary
        </Button>
      ),
    },
  ];
  return (
    <Frame active="/users" title="Users">
      <Content {...state}>
        <div className="grid gap-5">
          <Stats summary={summary} />
          <Panel
            title="All Employees"
            actions={
              <>
                <label className="flex items-center">
                  <span className="sr-only">Search users</span>
                  <input
                    className={`h-11 max-w-full rounded-sm border border-border px-3 text-sm ${focus}`}
                    type="search"
                    placeholder="Search users"
                    value={query}
                    onChange={(event) => onQuery(event.currentTarget.value)}
                  />
                </label>
                <Tabs items={userFilters} value={filter} onChange={onFilter} label="Verification status" />
              </>
            }
          >
            <DataTable
              label="All employees"
              columns={columns}
              rows={users}
              onLoadMore={onLoadMore}
              emptyState={<EmptyState title="No matching employees" />}
            />
          </Panel>
        </div>
        <Modal
          open={selected !== null}
          onClose={() => onSelect(null)}
          title="Initiate test pay-in"
          description="Review the eligible employee and salary amount before continuing."
          actions={
            selected ? (
              <>
                <Button variant="outline" onClick={() => onSelect(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={submitting || selected.verification !== "verified" || !selected.salaryAccount}
                  onClick={() => onPay(selected.id, selected.salary)}
                >
                  {submitting ? "Submitting…" : "Pay salary"}
                </Button>
              </>
            ) : null
          }
        >
          {selected ? (
            <Details
              items={[
                { label: "Employee", value: selected.name },
                { label: "Salary", value: formatMoney(selected.salary) },
                { label: "Bank", value: selected.salaryAccount?.bankName ?? "Pending" },
              ]}
            />
          ) : null}
          {errors?.money ? <p className="mt-2 text-sm text-danger">{errors.money}</p> : null}
        </Modal>
      </Content>
    </Frame>
  );
}

export const userTabs = [
  { key: "activity", label: "Financial activity" },
  { key: "rules", label: "Split rules" },
  { key: "wallets", label: "Wallets" },
  { key: "beneficiaries", label: "Beneficiaries" },
  { key: "details", label: "Account details" },
] as const;
export type DetailTab = (typeof userTabs)[number]["key"];
type WalletSummary = { name: string; category: string; money: Money; basisPoints: number };
type UserRule = {
  id: string;
  name: string;
  method: { money: Money } | { basisPoints: number };
  allocated: Money;
  createdAt: string;
};
type UserBeneficiary = { id: string; name: string; bank: string; lastFour: string; category: string };
export function AdminUserDetail({
  user,
  tab,
  onTab,
  activity,
  wallets,
  splitRules,
  beneficiaries,
  ...state
}: State & {
  user: Employee;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  activity: CursorPage<Activity>;
  wallets: CursorPage<WalletSummary>;
  splitRules: CursorPage<UserRule>;
  beneficiaries: CursorPage<UserBeneficiary>;
}) {
  const ruleColumns: TableColumn<UserRule>[] = [
    { key: "name", label: "Rule Name", render: ({ name }) => name },
    {
      key: "method",
      label: "Method",
      render: ({ method }) =>
        "money" in method ? formatMoney(method.money) : formatPercent(method.basisPoints),
    },
    { key: "date", label: "Date Created", render: ({ createdAt }) => date(createdAt) },
    { key: "amount", label: "Allocated This Month", render: ({ allocated }) => formatMoney(allocated) },
  ];
  const recipientColumns: TableColumn<UserBeneficiary>[] = [
    { key: "name", label: "Recipient / Entity", render: ({ name }) => name },
    { key: "bank", label: "Bank Name", render: ({ bank }) => bank },
    { key: "account", label: "Account Number", render: ({ lastFour }) => `•••••${lastFour}` },
    { key: "category", label: "Category", render: ({ category }) => category },
  ];
  return (
    <Frame active="/users" title={user.name} subtitle={`Users / ${user.name}`}>
      <Content {...state}>
        <div className="grid gap-5">
          <section className="flex flex-wrap items-center gap-4 rounded-[20px] bg-primary-50 p-5">
            <Avatar src={user.avatarUrl} name={user.name} size={72} />
            <div className="min-w-0">
              <p className="text-xl font-semibold">{user.name}</p>
              <p className="break-all text-sm">{user.email}</p>
              <p className="mt-1 text-sm text-gray-700">
                Country: {user.country} · Joined: {date(user.createdAt)}
              </p>
            </div>
          </section>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Active Wallet", wallets.data.length],
              ["Saved Beneficiaries", beneficiaries.data.length],
              ["Expected Salary Date", user.payday],
              ["Active Split Rule", splitRules.data.length],
            ].map(([label, value]) => (
              <Panel key={label} title={String(label)}>
                <p className="text-2xl font-semibold">{value}</p>
              </Panel>
            ))}
          </div>
          <Tabs items={userTabs} value={tab} onChange={onTab} label="Employee details" />
          <div key={tab} className="paysplit-swap grid min-w-0 gap-5">
            {tab === "activity" ? (
              <Panel title="Financial Activity">
                <DataTable label="Financial activity" columns={activityColumns} rows={activity} />
              </Panel>
            ) : null}
            {tab === "rules" ? (
              <Panel title="All Split Rules">
                <DataTable label="All split rules" columns={ruleColumns} rows={splitRules} />
              </Panel>
            ) : null}
            {tab === "wallets" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  {wallets.data.map((wallet) => (
                    <Panel key={wallet.name} title={wallet.name}>
                      <p className="text-sm text-gray-700">{wallet.category}</p>
                      <p className="my-3 text-xl font-semibold">{formatMoney(wallet.money)}</p>
                      <progress
                        className="w-full accent-primary-600"
                        max={10000}
                        value={Math.min(10000, wallet.basisPoints)}
                        aria-label={`${wallet.name} target progress`}
                      />
                      <p className="text-xs">{formatPercent(wallet.basisPoints)}</p>
                    </Panel>
                  ))}
                </div>
                <Panel title="All Wallet Activity">
                  <DataTable label="Wallet activity" columns={activityColumns} rows={activity} />
                </Panel>
              </>
            ) : null}
            {tab === "beneficiaries" ? (
              <Panel title="All Beneficiaries">
                <DataTable label="All beneficiaries" columns={recipientColumns} rows={beneficiaries} />
              </Panel>
            ) : null}
            {tab === "details" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Panel title="Account Details">
                  <Details
                    items={[
                      {
                        label: "Account Number",
                        value: user.salaryAccount ? `••••••${user.salaryAccount.lastFour}` : "Pending",
                      },
                      { label: "Account Name", value: user.name },
                      { label: "Bank Name", value: user.salaryAccount?.bankName ?? "Pending" },
                      { label: "Salary Amount", value: formatMoney(user.salary) },
                    ]}
                  />
                </Panel>
                <Panel title="KYC Verification Checklist">
                  <Details
                    items={[
                      {
                        label: "Biometric Selfie",
                        value: <StatusBadge tone={tones[user.verification]}>{user.verification}</StatusBadge>,
                      },
                      {
                        label: "Government ID / BVN / NIN",
                        value: user.verification === "verified" ? "Verified" : "Awaiting review",
                      },
                    ]}
                  />
                </Panel>
              </div>
            ) : null}
          </div>
        </div>
      </Content>
    </Frame>
  );
}

type AccountForm = {
  errors?: Record<string, string>;
  submitting: boolean;
  onSubmit: (values: Record<string, FormDataEntryValue | boolean>) => void;
};
function handleForm(callback: AccountForm["onSubmit"]) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    callback(Object.fromEntries(new FormData(event.currentTarget)));
  };
}

export function AdminSettings({
  name,
  email,
  createdAt,
  phoneNumber,
  onSubmit,
  errors,
  submitting,
  ...state
}: State & AccountForm & { name: string; email: string; createdAt: string; phoneNumber: string }) {
  const staff = useContext(StaffContext);
  const error = (key: string) => (errors?.[key] ? { error: errors[key] } : {});
  return (
    <Frame active="/settings" title="Settings">
      <Content {...state}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Panel title="Administrator">
            <Avatar src={staff.avatarUrl} name={name} size={72} className="mb-4" />
            <p className="text-xl font-semibold">{name}</p>
            <StatusBadge tone="info">{staff.roleLabel}</StatusBadge>
            <Details
              items={[
                { label: "Account ID", value: email },
                { label: "Created", value: date(createdAt) },
              ]}
            />
          </Panel>
          <div className="grid gap-4">
            <Panel title="Personal details">
              <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleForm(onSubmit)}>
                <Input
                  label="First name"
                  name="firstName"
                  defaultValue={name.split(" ")[0]}
                  required
                  {...error("firstName")}
                />
                <Input
                  label="Last name"
                  name="lastName"
                  defaultValue={name.split(" ").slice(1).join(" ")}
                  required
                  {...error("lastName")}
                />
                <Input
                  label="Email address"
                  name="email"
                  type="email"
                  defaultValue={email}
                  required
                  {...error("email")}
                />
                <Input
                  label="Phone Number"
                  name="phoneNumber"
                  type="tel"
                  defaultValue={phoneNumber}
                  {...error("phoneNumber")}
                />
                <Button type="submit" disabled={submitting}>
                  Save changes
                </Button>
              </form>
            </Panel>
            <Panel title="Security">
              <form className="grid gap-4" onSubmit={handleForm(onSubmit)}>
                <Input
                  label="Current Password"
                  name="currentPassword"
                  type="password"
                  placeholder="Enter current password"
                  required
                  {...error("currentPassword")}
                />
                <Input
                  label="New Password"
                  name="newPassword"
                  type="password"
                  placeholder="Enter new password"
                  required
                  {...error("newPassword")}
                />
                <Input
                  label="Confirm New Password"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter new password"
                  required
                  {...error("confirmPassword")}
                />
                <Button type="submit" disabled={submitting}>
                  Update password
                </Button>
              </form>
            </Panel>
          </div>
        </div>
      </Content>
    </Frame>
  );
}

export function AdminLogin({
  recovery = false,
  onSubmit,
  errors,
  submitting,
  step,
  message,
}: AccountForm & {
  recovery?: boolean;
  /** "code": Clerk emailed a sign-in code. "reset": Clerk emailed a password reset code. */
  step?: "code" | "reset";
  message?: string;
}) {
  const code = (
    <Input
      label="Verification code"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      required
      {...(errors?.code ? { error: errors.code } : {})}
    />
  );
  return (
    <div className="flex min-h-dvh bg-canvas p-3 sm:p-5">
      <div className="flex flex-1 flex-col justify-between rounded-[20px] bg-white">
        <header className="flex h-[72px] items-center border-b border-border px-5 sm:px-8">
          <Brand />
        </header>
        <main className="paysplit-page-enter mx-auto w-full max-w-[588px] px-5 py-10 sm:px-6">
          <header className="mb-6 text-center">
            <h1 className="text-2xl font-medium">{recovery ? "Forgot password?" : "Welcome back!"}</h1>
            <p className="mt-1 text-sm text-gray-700">
              {step
                ? "Enter the code we emailed you."
                : recovery
                  ? "Enter your admin email to receive reset instructions."
                  : "Please enter your details, to log in to your account"}
            </p>
            {message ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                {message}
              </p>
            ) : null}
          </header>
          <form className="grid gap-4" onSubmit={handleForm(onSubmit)}>
            {step ? code : null}
            {step === "reset" ? (
              <Input
                label="New password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="******"
                required
                {...(errors?.password ? { error: errors.password } : {})}
              />
            ) : null}
            {step ? null : (
              <Input
                label="Email"
                name="email"
                type="email"
                placeholder="Enter your email"
                autoComplete="email"
                required
                {...(errors?.email ? { error: errors.email } : {})}
              />
            )}
            {!recovery && !step ? (
              <>
                <Input
                  label="Password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="******"
                  required
                  {...(errors?.password ? { error: errors.password } : {})}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Checkbox label="Remember for 30 days" name="remember" />
                  <Link
                    href="/forgot-password"
                    className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
                  >
                    Forgot password
                  </Link>
                </div>
              </>
            ) : null}
            <div className="mt-4 border-t border-border pt-6">
              <Button className="h-[60px] w-full" type="submit" disabled={submitting}>
                {recovery && !step ? "Send reset instructions" : "Confirm"}
              </Button>
            </div>
          </form>
        </main>
        <footer className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm sm:px-8">
          <p>Paysplit 2026</p>
          <p className="flex items-center gap-2 text-gray-700">
            <Image src="/login/global.svg" alt="" width={14} height={14} unoptimized /> English · United
            States
          </p>
        </footer>
      </div>
    </div>
  );
}
