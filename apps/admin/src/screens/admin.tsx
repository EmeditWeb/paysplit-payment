"use client";

import type {
  AdminMember,
  AdminMemberDetail,
  AdminSalary,
  AdminSummary,
  AuditEntry,
} from "@paysplit/contracts";
import {
  Avatar,
  Brand,
  Button,
  Checkbox,
  type CursorPage,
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
  WalletSymbol,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { createContext, type FormEvent, type ReactNode, useContext, useState } from "react";
import { AdminTable } from "./admin-table";
import { type Activity, type Kyc, verificationOf } from "./types";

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
  { href: "/audit", label: "Activity log" },
  { href: "/settings", label: "Settings" },
];

/** The signed-in staff member, shown in the header and on the settings page. */
export type Staff = {
  name: string;
  avatarUrl: string | null;
  roleLabel: string;
  /** The notifications bell, filled in by the live console. */
  bell?: ReactNode;
};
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
    <div className="min-h-dvh bg-[#f8fafb] text-charcoal">
      <header className="border-b border-border bg-surface">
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
            className="col-span-2 row-start-2 grid grid-cols-4 md:col-span-1 md:col-start-2 md:row-start-1 md:flex"
          >
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === (active === "/salaries" ? "/" : active) ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center border-b-2 px-1 text-center text-xs md:h-[63px] md:px-3 md:text-sm ${focus} ${href === (active === "/salaries" ? "/" : active) ? "border-primary-500 font-semibold" : "border-transparent hover:bg-gray-50"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-self-end gap-2 md:col-start-3">
            <IconLink href="/users#employee-search" label="Search employees" icon="search" />
            {staff.bell}
            <Link
              href="/settings"
              className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-border px-2 text-sm sm:px-3 ${focus}`}
            >
              <Avatar src={staff.avatarUrl} name={staff.name} size={23} />
              <span className="hidden max-w-20 truncate sm:inline">{staff.name.split(" ")[0]}</span>
              <span className="sr-only sm:hidden">Staff settings</span>
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] px-4 pb-12 xl:px-9">
        <div key={title} className="paysplit-page-enter mb-3 grid gap-2 py-5">
          <h1 className={active === "/" ? "text-2xl font-medium sm:text-4xl" : "text-2xl font-medium"}>
            {title}
          </h1>
          <p className="text-sm text-field-hint">
            {active === "/" ? (
              subtitle
            ) : (
              <>
                <Link href="/" className="text-primary-700 hover:underline">
                  Dashboard
                </Link>
                {" / "}
                {active === "/users" ? (
                  <Link href="/users" className="text-primary-700 hover:underline">
                    Manage Users
                  </Link>
                ) : (
                  title
                )}
                {subtitle ? ` / ${subtitle}` : ""}
              </>
            )}
          </p>
        </div>
        {children}
      </main>
    </div>
  );
}

function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <ScrollReveal className="min-w-0 rounded-[24px] border border-border bg-gray-50 p-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3">
        <h2 className="py-2 text-lg font-medium">{title}</h2>
        {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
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
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-border bg-gray-50 p-1"
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === value}
          onClick={() => onChange(item.key)}
          className={`paysplit-press min-h-11 min-w-11 rounded-lg px-3 text-sm transition-colors ${focus} ${item.key === value ? "bg-surface font-semibold text-charcoal shadow-xs" : "text-gray-700 hover:bg-surface"}`}
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}
const iconPaths = {
  search: "M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  bell: "M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9m-9 12a3 3 0 0 0 6 0",
  next: "m9 5 7 7-7 7",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  payment: "M12 15V3m-4 4 4-4 4 4m4 5a8 8 0 1 1-16 0",
};

export function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

function IconLink({ href, label, icon }: { href: string; label: string; icon: keyof typeof iconPaths }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={`inline-grid size-11 shrink-0 place-items-center rounded-xl border border-border hover:bg-gray-50 ${focus}`}
    >
      <Icon name={icon} />
    </Link>
  );
}

const groupPanel = "grid min-w-0 gap-4 rounded-[28px] border border-border bg-surface p-2 sm:p-4";
const compactMoney = (money: Money) => formatMoney(money).replace(/\.00$/, "");
const ordinalRule = new Intl.PluralRules("en", { type: "ordinal" });
const suffixes: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
const ordinal = (day: number) => `${day}${suffixes[ordinalRule.select(day)] ?? "th"}`;

function Stats({ summary, includePaid }: { summary: AdminSummary; includePaid?: boolean }) {
  return (
    <div
      className={`grid gap-3 sm:grid-cols-2 lg:gap-4 ${includePaid ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}
    >
      <StaffMetric
        label="Total Users"
        value={summary.total}
        detail="Enrolled Employees"
        href="/users"
        cta={includePaid}
      />
      <StaffMetric
        label="Verified Users"
        value={summary.verified}
        detail={
          summary.total
            ? `${formatPercent(Math.round((summary.verified * 10_000) / summary.total))} verification rate`
            : "KYC complete"
        }
        href="/users?status=verified"
      />
      <StaffMetric
        label="Pending Verification"
        value={summary.inReview}
        detail="Pending compliance ID review"
        href="/users?status=review"
      />
      {includePaid ? (
        <StaffMetric
          label="Total Salary Paid"
          value={compactMoney(summary.salaryReceived)}
          detail="Confirmed into salary accounts"
          href="/salaries"
        />
      ) : null}
    </div>
  );
}

function StaffMetric({
  label,
  value,
  detail,
  href,
  onPress,
  cta,
}: {
  label: string;
  value: ReactNode;
  detail?: string | undefined;
  href?: string;
  onPress?: () => void;
  cta?: boolean | undefined;
}) {
  const arrowClass = `grid size-11 shrink-0 place-items-center rounded-lg text-field-hint hover:bg-surface ${focus}`;
  return (
    <article className="grid min-w-0 content-start gap-2 rounded-[20px] bg-linear-to-b from-primary-50 to-canvas px-4 pt-2 pb-4 sm:min-h-[150px] lg:px-5">
      <div className="flex min-h-11 items-center justify-between gap-1">
        <h2 className="min-w-0 text-sm font-medium lg:text-base">{label}</h2>
        {href ? (
          <Link href={href} aria-label={`View ${label.toLowerCase()}`} className={arrowClass}>
            <Icon name="next" />
          </Link>
        ) : onPress ? (
          <button
            type="button"
            aria-label={`View ${label.toLowerCase()}`}
            className={arrowClass}
            onClick={onPress}
          >
            <Icon name="next" />
          </button>
        ) : null}
      </div>
      <p className="text-[clamp(1.25rem,2.18vw,2rem)] leading-tight font-semibold tabular-nums [overflow-wrap:anywhere]">
        {value}
      </p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs text-field-hint lg:text-sm">
        {detail ? <p>{detail}</p> : null}
        {cta && href ? (
          <Link className={`text-primary-700 underline underline-offset-2 ${focus}`} href={href}>
            Browse/view all
          </Link>
        ) : null}
      </div>
    </article>
  );
}

function EmployeeName({ name, email, username }: { name: string; email?: string; username?: string | null }) {
  return (
    <div className="min-w-0 leading-[1.2]">
      <p className="font-medium">{name}</p>
      {username ? <p className="mt-0.5 text-xs text-field-hint">@{username}</p> : null}
      {email ? (
        <p className="mt-0.5 text-xs text-field-hint" title={email}>
          {email}
        </p>
      ) : null}
    </div>
  );
}

const tones = { verified: "success", "in review": "pending", unverified: "neutral" } as const;
function Verification({ status }: { status: AdminMember["kycStatus"] }) {
  const label = verificationOf(status);
  return (
    <StatusBadge tone={tones[label]}>
      <span className="capitalize">{label}</span>
    </StatusBadge>
  );
}
const firstColumns = [
  {
    key: "employee",
    label: "Employee",
    primary: true,
    render: ({ name, email, username }) => <EmployeeName name={name} email={email} username={username} />,
  },
  {
    key: "verification",
    label: "KYC Verification",
    render: ({ kycStatus }) => <Verification status={kycStatus} />,
  },
  { key: "date", label: "Date Joined", render: ({ createdAt }) => date(createdAt) },
] as const satisfies readonly TableColumn<AdminMember>[];
const activityColumns: TableColumn<Activity>[] = [
  { key: "reference", label: "Reference", render: ({ reference }) => reference },
  { key: "destination", label: "Destination", render: ({ title }) => title },
  { key: "category", label: "Category", render: ({ category }) => category },
  { key: "date", label: "Date", render: ({ createdAt }) => date(createdAt) },
  {
    key: "status",
    label: "Status",
    render: ({ status }) => (
      <StatusBadge tone={status === "failed" ? "danger" : status === "successful" ? "success" : "pending"}>
        <span className="capitalize">{status === "successful" ? "Success" : status}</span>
      </StatusBadge>
    ),
  },
  {
    key: "money",
    label: "Amount",
    render: ({ money, type }) => (
      <span
        className={
          type === "wallet" ? "text-primary-700" : money.amountMinor < 0 ? "text-danger" : "text-success"
        }
      >
        {compactMoney(money)}
      </span>
    ),
  },
];
const splitLabels = {
  pending: ["Payouts on the way", "pending"],
  successful: ["Split", "success"],
  partially_completed: ["Partly split", "pending"],
  failed: ["Failed", "danger"],
} as const;
const salaryColumns: TableColumn<AdminSalary>[] = [
  { key: "reference", label: "Reference", render: ({ reference }) => reference },
  {
    key: "employee",
    label: "Employee",
    primary: true,
    render: ({ member }) => (
      <Link
        className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`}
        href={`/users/${member.id}`}
      >
        {member.name}
      </Link>
    ),
  },
  { key: "date", label: "Date", render: ({ receivedAt }) => date(receivedAt) },
  {
    key: "split",
    label: "Split",
    render: ({ split }) =>
      split ? (
        <StatusBadge tone={splitLabels[split.status][1]}>{splitLabels[split.status][0]}</StatusBadge>
      ) : (
        "No rules ran"
      ),
  },
  {
    key: "allocated",
    label: "Sent on by rules",
    render: ({ split }) => (split ? formatMoney(split.allocated) : "None"),
  },
  { key: "money", label: "Amount", render: ({ money }) => formatMoney(money) },
];
const auditLabels = {
  kyc_approved: "Approved verification",
  kyc_rejected: "Rejected verification",
  kyc_retry_asked: "Asked for another try",
  kyc_review_needed: "Waiting for review",
  test_salary_started: "Started a test salary",
  reminder_sent: "Sent a setup reminder",
  announcement_sent: "Messaged all users",
  sign_up: "Signed up",
  sign_in: "Signed in",
  sign_out: "Signed out",
  security_change: "Security change",
  salary_received: "Salary received",
  run_now: "Ran the rules",
  transfer_sent: "Sent to a member",
  wallet_move: "Moved from a wallet",
  setup_change: "Setup change",
  page_visit: "Page visit",
  server_error: "Server error",
  provider_down: "Provider not answering",
  daily_check: "Daily check",
  webhook_refused: "Webhook refused",
  email_failed: "Email not sent",
} as const satisfies Record<AuditEntry["action"], string>;

/** The log's sections, in order, as in the filter chips. */
const sections = [
  { key: "auth", label: "Auth", tag: "bg-primary-50 text-primary-700" },
  { key: "activity", label: "Activity", tag: "bg-gray-100 text-success" },
  { key: "staff", label: "Staff", tag: "bg-gray-100 text-gray-800" },
  { key: "navigation", label: "Navigation", tag: "bg-gray-50 text-gray-700" },
  { key: "system", label: "System", tag: "bg-gray-100 text-orange" },
] as const satisfies readonly { key: AuditEntry["category"]; label: string; tag: string }[];
const sectionOf = (key: AuditEntry["category"]) => sections.find((s) => s.key === key) ?? sections[0];
const levelTag = { info: null, warning: "text-orange", error: "text-danger" } as const;
const timeOf = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  dateStyle: "medium",
  timeStyle: "short",
});
const auditColumns: TableColumn<AuditEntry>[] = [
  { key: "date", label: "When", render: ({ createdAt }) => timeOf.format(new Date(createdAt)) },
  {
    key: "section",
    label: "Section",
    render: ({ category }) => (
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${sectionOf(category).tag}`}>
        {sectionOf(category).label}
      </span>
    ),
  },
  {
    key: "action",
    label: "What",
    primary: true,
    render: ({ action, level, detail }) => (
      <span className="grid gap-0.5">
        <span className={`font-medium ${levelTag[level] ?? ""}`}>
          {level === "info" ? "" : `${level === "error" ? "Error" : "Warning"}: `}
          {auditLabels[action]}
        </span>
        {detail ? <span className="text-xs text-gray-700">{detail}</span> : null}
      </span>
    ),
  },
  { key: "actor", label: "Who", render: ({ actor }) => actor },
  {
    key: "member",
    label: "Member",
    render: ({ member, category, actor }) =>
      member ? (
        <span className="grid">
          <Link className={`text-primary-700 hover:underline ${focus}`} href={`/users/${member.id}`}>
            {member.name}
          </Link>
          <Link
            className={`text-xs text-gray-700 hover:underline ${focus}`}
            href={`/audit?member=${member.id}`}
          >
            Only their entries
          </Link>
        </span>
      ) : category === "system" ? (
        "System"
      ) : actor.endsWith("(staff)") ? (
        "Staff"
      ) : (
        "-"
      ),
  },
  {
    key: "where",
    label: "Where",
    render: ({ device, city }) => [device, city].filter(Boolean).join(", ") || "-",
  },
];

type Paged<T> = { rows: CursorPage<T>; onLoadMore: () => void; loadingMore: boolean };
export function AdminSalaries(props: Paged<AdminSalary>) {
  return (
    <Frame active="/salaries" title="Salaries">
      <Panel title="All Salary Payments">
        <AdminTable
          label="All salary payments"
          columns={salaryColumns}
          {...props}
          emptyState={<EmptyState title="No salary payments yet" />}
        />
      </Panel>
    </Frame>
  );
}
export function AdminAuditLog({
  counts,
  section,
  member,
  ...props
}: Paged<AuditEntry> & {
  counts: Record<AuditEntry["category"], number>;
  section: string | undefined;
  member: string | undefined;
}) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const href = (key?: string) => {
    const query = new URLSearchParams();
    if (key) query.set("section", key);
    if (member) query.set("member", member);
    return `/audit${query.size ? `?${query.toString()}` : ""}`;
  };
  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm ${focus} ${active ? "border-primary-500 bg-primary-50 font-semibold text-primary-700" : "border-border hover:bg-gray-50"}`;
  return (
    <Frame active="/audit" title="Activity log">
      <Panel title={member ? "One member's activity" : "Everything that happened"}>
        <div className="mb-4 grid gap-3">
          <nav aria-label="Log sections" className="flex flex-wrap gap-2">
            <Link href={href()} aria-current={section ? undefined : "page"} className={chip(!section)}>
              All <span className="text-xs text-gray-700">{total}</span>
            </Link>
            {sections.map((s) => (
              <Link
                key={s.key}
                href={href(s.key)}
                aria-current={section === s.key ? "page" : undefined}
                className={chip(section === s.key)}
              >
                {s.label} <span className="text-xs text-gray-700">{counts[s.key]}</span>
              </Link>
            ))}
          </nav>
          <p className="text-xs text-gray-700">
            Counts are for the last 90 days. Entries are kept 90 days; staff actions are kept for good.
            Sign-ins show the device and approximate city, never an IP address.
            {member ? (
              <>
                {" "}
                <Link
                  className="text-primary-700 hover:underline"
                  href={section ? `/audit?section=${section}` : "/audit"}
                >
                  Show everyone
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <AdminTable
          label="Activity log"
          columns={auditColumns}
          {...props}
          emptyState={<EmptyState title="Nothing has been recorded yet" />}
        />
      </Panel>
    </Frame>
  );
}

function OverviewSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder="Search"
        className={`h-10 w-full max-w-36 rounded-lg border border-border bg-surface px-3 text-sm ${focus}`}
      />
    </label>
  );
}

export function AdminOverview({
  greeting,
  name,
  createdAt,
  summary,
  users,
  salaries,
}: {
  greeting: string;
  name: string;
  createdAt: string;
  summary: AdminSummary;
  users: CursorPage<AdminMember>;
  salaries: CursorPage<AdminSalary>;
}) {
  const [userSearch, setUserSearch] = useState("");
  const [salarySearch, setSalarySearch] = useState("");
  const [payment, setPayment] = useState<AdminSalary | null>(null);
  const employees = new Map(users.data.map((member) => [member.id, member]));
  const visibleUsers = {
    ...users,
    data: users.data.filter(({ name, email, username }) =>
      `${name} ${email} ${username ?? ""}`.toLowerCase().includes(userSearch.trim().toLowerCase()),
    ),
  };
  const visibleSalaries = {
    ...salaries,
    data: salaries.data.filter(({ reference, member }) =>
      `${reference} ${member.name} ${employees.get(member.id)?.email ?? ""}`
        .toLowerCase()
        .includes(salarySearch.trim().toLowerCase()),
    ),
  };
  return (
    <Frame active="/" title={`${greeting}, ${name}!`} subtitle={date(createdAt)}>
      <div className="grid gap-5">
        <Stats summary={summary} includePaid />
        <div className={`${groupPanel} lg:grid-cols-2`}>
          <Panel
            title="Recent Users"
            actions={
              <OverviewSearch label="Search recent users" value={userSearch} onChange={setUserSearch} />
            }
          >
            <AdminTable
              label="Recent users"
              columns={[
                firstColumns[0],
                { ...firstColumns[2], label: "Joined" },
                { ...firstColumns[1], label: "Verification" },
                {
                  key: "status",
                  label: "Status",
                  render: ({ salaryAccount }) => (
                    <StatusBadge tone={salaryAccount ? "success" : "neutral"}>
                      {salaryAccount ? "Account ready" : "Pending"}
                    </StatusBadge>
                  ),
                },
                {
                  key: "action",
                  label: "Action",
                  render: ({ id, name }) => (
                    <IconLink icon="eye" href={`/users/${id}`} label={`View ${name}`} />
                  ),
                },
              ]}
              selectable
              rows={visibleUsers}
              emptyState={<EmptyState title="No recent users found" />}
              footer={
                <Link
                  href="/users"
                  className={`inline-flex min-h-11 items-center gap-1 text-sm text-primary-700 ${focus}`}
                >
                  View Full List <Icon name="next" />
                </Link>
              }
            />
          </Panel>
          <Panel
            title="Recent Salary Payment"
            actions={
              <OverviewSearch
                label="Search salary payments"
                value={salarySearch}
                onChange={setSalarySearch}
              />
            }
          >
            <AdminTable
              label="Recent salary payments"
              columns={[
                {
                  key: "employee",
                  primary: true,
                  label: "Employee",
                  render: ({ member }) => {
                    const employee = employees.get(member.id);
                    return (
                      <div className="flex items-center gap-2">
                        <span className="hidden shrink-0 rounded bg-primary-50 p-1 text-primary-700 xl:block">
                          <Icon name="payment" />
                        </span>
                        <EmployeeName
                          name={member.name}
                          {...(employee ? { email: employee.email, username: employee.username } : {})}
                        />
                      </div>
                    );
                  },
                },
                { key: "reference", label: "Pay ID", render: ({ reference }) => reference },
                {
                  key: "status",
                  label: "Status",
                  render: () => <StatusBadge tone="success">Completed</StatusBadge>,
                },
                {
                  key: "amount",
                  label: "Amount",
                  render: ({ money }) => (
                    <span className="font-medium text-primary-700">{compactMoney(money)}</span>
                  ),
                },
                {
                  key: "action",
                  label: "Action",
                  render: (salary) => (
                    <button
                      type="button"
                      className={`grid size-11 place-items-center rounded-lg hover:bg-gray-50 ${focus}`}
                      aria-label={`View payment ${salary.reference}`}
                      onClick={() => setPayment(salary)}
                    >
                      <Icon name="payment" />
                    </button>
                  ),
                },
              ]}
              rows={visibleSalaries}
              emptyState={
                <EmptyState title={salarySearch ? "No matching payments" : "No salary payments yet"} />
              }
              footer={
                <Link
                  href="/salaries"
                  className={`inline-flex min-h-11 items-center gap-1 text-sm text-primary-700 ${focus}`}
                >
                  View Full Ledger <Icon name="next" />
                </Link>
              }
            />
          </Panel>
        </div>
      </div>
      <Modal open={payment !== null} onClose={() => setPayment(null)} title="Salary payment">
        {payment ? (
          <Details
            items={[
              { label: "Employee", value: payment.member.name },
              { label: "Pay ID", value: payment.reference },
              { label: "Amount", value: compactMoney(payment.money) },
              { label: "Received", value: date(payment.receivedAt) },
              {
                label: "Split",
                value: payment.split ? splitLabels[payment.split.status][0] : "No rules ran",
              },
            ]}
          />
        ) : null}
      </Modal>
    </Frame>
  );
}

const userFilters = [
  { key: "all", label: "All" },
  { key: "verified", label: "Verified" },
  { key: "unverified", label: "Unverified" },
  { key: "review", label: "In review" },
] as const;
export type UserFilter = (typeof userFilters)[number]["key"];
/** A test salary needs a verified member with an account to pay into. The API checks this too. */
export const canBePaid = (member: AdminMember) =>
  member.kycStatus === "approved" && member.salaryAccount !== null;

export function AdminUsers({
  users,
  summary,
  filter,
  query,
  onQuery,
  onFilter,
  onPay,
  onLoadMore,
  loadingMore,
  actions,
  children,
}: {
  users: CursorPage<AdminMember>;
  summary: AdminSummary;
  filter: UserFilter;
  query: string;
  onQuery: (query: string) => void;
  onFilter: (filter: UserFilter) => void;
  /** Left out when this member of staff can't send test salaries. */
  onPay: ((member: AdminMember) => void) | undefined;
  onLoadMore: () => void;
  loadingMore: boolean;
  /** Beside the search box. */
  actions?: ReactNode;
  /** The test salary window. */
  children?: ReactNode;
}) {
  const columns: TableColumn<AdminMember>[] = [
    firstColumns[0],
    { key: "country", label: "Country", render: ({ country }) => country ?? "Not given" },
    firstColumns[2],
    firstColumns[1],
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
    {
      key: "paid",
      label: "Total Amount Paid",
      render: ({ salaryReceived }) => formatMoney(salaryReceived),
    },
    { key: "payday", label: "Pay Date", render: ({ payday }) => (payday ? ordinal(payday) : "Not set") },
    {
      key: "salary",
      label: "Salary Amount",
      render: ({ expectedSalary }) => (expectedSalary ? formatMoney(expectedSalary) : "Not set"),
    },
    {
      key: "action",
      label: "Action",
      render: (member) => (
        <div className="flex flex-nowrap items-center justify-end gap-2">
          {onPay && canBePaid(member) ? (
            <Button size="sm" className="h-11! whitespace-nowrap px-3! text-xs" onClick={() => onPay(member)}>
              Pay salary
            </Button>
          ) : member.salaryReceived.amountMinor > 0 ? (
            <span
              className="text-xs font-medium text-success"
              title="Has previously received a confirmed salary"
            >
              Paid
            </span>
          ) : null}
          <IconLink icon="eye" href={`/users/${member.id}`} label={`View ${member.name}`} />
        </div>
      ),
    },
  ];
  return (
    <Frame active="/users" title="Users">
      <div className="grid gap-5">
        <Stats summary={summary} />
        <div className={groupPanel}>
          <Panel
            title="All Employees"
            actions={
              <>
                <label className="flex items-center">
                  <span className="sr-only">Search users</span>
                  <input
                    className={`h-11 max-w-full rounded-sm border border-border px-3 text-sm ${focus}`}
                    type="search"
                    id="employee-search"
                    placeholder="Name, email or account ID"
                    value={query}
                    onChange={(event) => onQuery(event.currentTarget.value)}
                  />
                </label>
                {actions}
                <Tabs items={userFilters} value={filter} onChange={onFilter} label="Verification status" />
              </>
            }
          >
            <AdminTable
              label="All employees"
              columns={columns}
              rows={users}
              selectable
              onLoadMore={onLoadMore}
              loadingMore={loadingMore}
              emptyState={<EmptyState title="No matching employees" />}
            />
          </Panel>
        </div>
      </div>
      {children}
    </Frame>
  );
}

export const userTabs = [
  { key: "activity", label: "Transactions" },
  { key: "rules", label: "Split rules" },
  { key: "wallets", label: "Wallets" },
  { key: "beneficiaries", label: "Beneficiaries" },
  { key: "details", label: "Profile & Verification" },
] as const;
export type DetailTab = (typeof userTabs)[number]["key"];
type UserRule = AdminMemberDetail["rules"][number];
type UserBeneficiary = AdminMemberDetail["beneficiaries"][number];
const all = <T,>(data: T[]): CursorPage<T> => ({ data, nextCursor: null });
const kycFacts = (kyc: Kyc, maskedPhone: string | null) => [
  { label: "Phone number", value: maskedPhone ?? "Not given" },
  ...(kyc
    ? [
        { label: "ID checked", value: `${kyc.method.toUpperCase()} ${kyc.maskedIdNumber}` },
        {
          label: "Name matches the ID",
          value: kyc.nameMatched === null ? "Not checked in the sandbox" : kyc.nameMatched ? "Yes" : "No",
        },
        { label: "Face check tries", value: kyc.faceAttempts },
        {
          label: "Weakest face match",
          value: kyc.faceMatch === null ? "No face check yet" : `${Math.round(kyc.faceMatch)}%`,
        },
        ...(kyc.reason ? [{ label: "Last message to the member", value: kyc.reason }] : []),
        ...(kyc.decidedAt ? [{ label: "Decided", value: timeOf.format(new Date(kyc.decidedAt)) }] : []),
      ]
    : [{ label: "ID checked", value: "Not started" }]),
];
export function AdminUserDetail({
  detail: { member: user, kyc, maskedPhone, wallets, beneficiaries, rules, transactions },
  tab,
  onTab,
  actions,
  children,
}: {
  detail: AdminMemberDetail;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  /** Beside the member's name. */
  actions?: ReactNode;
  /** Above the tabs: the review panel when this member is waiting for a decision. */
  children?: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [activityFilter, setActivityFilter] = useState<"all" | "wallet" | "beneficiary">("all");
  const [direction, setDirection] = useState<"all" | "in" | "out">("all");
  const [ruleFilter, setRuleFilter] = useState<"all" | "active" | "paused">("all");
  const [inspection, setInspection] = useState<{
    title: string;
    items: { label: string; value: ReactNode }[];
  } | null>(null);
  const canFind = (...values: string[]) =>
    values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const ledger = [
    ...activityColumns,
    {
      key: "action",
      label: "Action",
      render: (item: Activity) => (
        <button
          type="button"
          className={`grid size-11 place-items-center rounded-lg hover:bg-gray-50 ${focus}`}
          aria-label={`View transaction ${item.reference}`}
          onClick={() =>
            setInspection({
              title: item.title,
              items: [
                { label: "Reference", value: item.reference },
                { label: "Amount", value: compactMoney(item.money) },
                { label: "Date", value: date(item.createdAt) },
                { label: "Status", value: item.status },
                ...(item.reason ? [{ label: "Reason", value: item.reason }] : []),
              ],
            })
          }
        >
          <Icon name="next" />
        </button>
      ),
    },
  ];
  const switchTab = (next: DetailTab) => {
    setSearch("");
    onTab(next);
  };
  const ruleColumns: TableColumn<UserRule>[] = [
    { key: "name", label: "Rule Name", render: ({ name }) => name },
    {
      key: "method",
      label: "Method",
      render: ({ allocation }) =>
        "money" in allocation ? formatMoney(allocation.money) : formatPercent(allocation.basisPoints),
    },
    { key: "date", label: "Date Created", render: ({ createdAt }) => date(createdAt) },
    { key: "destination", label: "Goes to", render: ({ destination }) => destination.name },
    { key: "status", label: "Status", render: ({ status }) => <span className="capitalize">{status}</span> },
    {
      key: "amount",
      label: "Allocated This Month",
      render: ({ allocatedThisMonth }) => formatMoney(allocatedThisMonth),
    },
  ];
  const recipientColumns: TableColumn<UserBeneficiary>[] = [
    { key: "name", label: "Recipient / Entity", render: ({ name }) => name },
    { key: "bank", label: "Bank Name", render: ({ bankName }) => bankName },
    { key: "account", label: "Account Number", render: ({ lastFour }) => `•••••${lastFour}` },
    {
      key: "category",
      label: "Category",
      render: ({ category }) => (
        <span className="rounded-md border border-border bg-gray-50 px-2 py-1">{category}</span>
      ),
    },
    {
      key: "action",
      label: "Action",
      render: (item) => (
        <button
          type="button"
          className={`grid size-11 place-items-center rounded-lg hover:bg-gray-50 ${focus}`}
          aria-label={`View ${item.name}`}
          onClick={() =>
            setInspection({
              title: item.name,
              items: [
                { label: "Bank", value: item.bankName },
                { label: "Account", value: `•••••${item.lastFour}` },
                { label: "Category", value: item.category },
              ],
            })
          }
        >
          <Icon name="eye" />
        </button>
      ),
    },
  ];
  return (
    <Frame active="/users" title="Users" subtitle={user.name}>
      <div className="grid gap-5">
        <section className="flex min-h-[149px] flex-wrap items-center gap-4 rounded-[20px] bg-gray-50 p-5 md:px-7">
          <Avatar src={user.avatarUrl} name={user.name} size={72} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-semibold [overflow-wrap:anywhere]">{user.name}</h2>
              <Verification status={user.kycStatus} />
            </div>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-field-hint">
              <span className="[overflow-wrap:anywhere]">{user.email}</span>
              <span>Account ID: {user.accountId}</span>
              {user.username ? <span>@{user.username}</span> : null}
              <span>Country: {user.country ?? "Not given"}</span>
              <span>Joined: {date(user.createdAt)}</span>
            </p>
          </div>
          {actions ? <div className="md:ml-auto">{actions}</div> : null}
        </section>
        {children}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StaffMetric
            label="Active Wallet"
            value={wallets.length}
            onPress={() => switchTab("wallets")}
            detail={
              wallets.length
                ? `Cumulative balance: ${formatMoney({ amountMinor: wallets.reduce((total, wallet) => total + wallet.balance.amountMinor, 0), currency: "NGN" })}`
                : undefined
            }
          />
          <StaffMetric
            label="Saved Beneficiaries"
            value={beneficiaries.length}
            onPress={() => switchTab("beneficiaries")}
            detail={
              beneficiaries.length
                ? `Across ${new Set(beneficiaries.map(({ category }) => category)).size} categories`
                : undefined
            }
          />
          <StaffMetric
            label="Active Split Rule"
            onPress={() => switchTab("rules")}
            value={rules.filter((rule) => rule.status === "active").length}
          />
          <StaffMetric
            label="Expected Salary Date"
            value={user.payday ? `${ordinal(user.payday)} of month` : "Not set"}
            onPress={() => switchTab("details")}
          />
        </div>
        <Tabs items={userTabs} value={tab} onChange={switchTab} label="Employee details" />
        <div key={tab} className={`paysplit-swap ${groupPanel}`}>
          {tab === "activity" ? (
            <Panel
              title="Financial Activity"
              actions={
                <>
                  <OverviewSearch label="Search financial activity" value={search} onChange={setSearch} />
                  <Tabs
                    items={[
                      { key: "all", label: "All" },
                      { key: "wallet", label: "Wallet" },
                      { key: "beneficiary", label: "Beneficiary" },
                    ]}
                    value={activityFilter}
                    onChange={setActivityFilter}
                    label="Activity type"
                  />
                </>
              }
            >
              <AdminTable
                selectable
                label="Financial activity"
                columns={ledger}
                rows={all(
                  transactions.filter(
                    (item) =>
                      (activityFilter === "all" || item.type === activityFilter) &&
                      canFind(item.title, item.reference, item.category),
                  ),
                )}
              />
            </Panel>
          ) : null}
          {tab === "rules" ? (
            <Panel
              title="All Split Rules"
              actions={
                <>
                  <OverviewSearch label="Search split rules" value={search} onChange={setSearch} />
                  <Tabs
                    items={[
                      { key: "all", label: "All" },
                      { key: "active", label: "Active" },
                      { key: "paused", label: "Paused" },
                    ]}
                    value={ruleFilter}
                    onChange={setRuleFilter}
                    label="Rule status"
                  />
                </>
              }
            >
              <AdminTable
                selectable
                label="All split rules"
                columns={ruleColumns}
                rows={all(
                  rules.filter(
                    (item) =>
                      (ruleFilter === "all" || item.status === ruleFilter) &&
                      canFind(item.name, item.destination.name),
                  ),
                )}
              />
            </Panel>
          ) : null}
          {tab === "wallets" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {wallets.map((wallet) => {
                  const progress = wallet.target?.amountMinor
                    ? Math.round((wallet.balance.amountMinor * 10_000) / wallet.target.amountMinor)
                    : null;
                  const category = wallet.category.trim().toLowerCase();
                  const tone =
                    category === "vacation"
                      ? { card: "from-success-bg", icon: "bg-success" }
                      : category === "emergency"
                        ? { card: "from-danger-bg", icon: "bg-danger" }
                        : category === "investment"
                          ? { card: "from-violet-600/15", icon: "bg-violet-600" }
                          : { card: "from-primary-50", icon: "bg-primary-600" };
                  return (
                    <article
                      key={wallet.id}
                      className={`min-w-0 rounded-[20px] bg-linear-to-b to-surface p-5 ${tone.card}`}
                    >
                      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`grid size-11 shrink-0 place-items-center rounded-lg ${tone.icon}`}
                          >
                            <WalletSymbol category={wallet.category} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{wallet.name}</h3>
                            <p className="text-xs text-field-hint">{wallet.category}</p>
                          </div>
                        </div>
                        <p className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">
                          {formatMoney(wallet.balance)}
                        </p>
                      </div>
                      {progress === null ? (
                        <p className="text-right text-xs">No target set</p>
                      ) : (
                        <>
                          <div className="flex flex-wrap justify-between gap-1 text-xs">
                            <p className="text-field-hint">
                              Target: {wallet.target ? compactMoney(wallet.target) : "Not set"}
                            </p>
                            <p className="font-semibold">{formatPercent(progress)}</p>
                          </div>
                          <progress
                            className="sr-only"
                            max={10000}
                            value={Math.max(0, Math.min(10000, progress))}
                            aria-label={`${wallet.name} target progress`}
                          />
                          <div aria-hidden="true" className="relative mt-2 h-6 rounded-lg bg-gray-150">
                            <div
                              className="h-full rounded-lg bg-[repeating-linear-gradient(135deg,#171717_0_5px,#343434_5px_8px)]"
                              style={{ width: `${Math.max(0, Math.min(100, progress / 100))}%` }}
                            />
                            <span
                              className="absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-charcoal bg-linear-to-r from-gray-700 to-surface"
                              style={{
                                left: `clamp(0.875rem, ${Math.max(0, Math.min(100, progress / 100))}%, calc(100% - 0.875rem))`,
                              }}
                            />
                          </div>
                        </>
                      )}
                      <p className="mt-5 border-t border-dashed border-border pt-3 text-center text-xs text-field-hint">
                        Created: {date(wallet.createdAt)}
                      </p>
                    </article>
                  );
                })}
              </div>
              <Panel
                title="All Wallet Activity"
                actions={
                  <>
                    <OverviewSearch label="Search wallet activity" value={search} onChange={setSearch} />
                    <Tabs
                      items={[
                        { key: "all", label: "All" },
                        { key: "in", label: "Money in" },
                        { key: "out", label: "Money out" },
                      ]}
                      value={direction}
                      onChange={setDirection}
                      label="Money direction"
                    />
                  </>
                }
              >
                <AdminTable
                  label="Wallet activity"
                  selectable
                  columns={ledger}
                  rows={all(
                    transactions.filter(
                      (item) =>
                        item.type === "wallet" &&
                        (direction === "all" ||
                          (direction === "in" ? item.money.amountMinor > 0 : item.money.amountMinor < 0)) &&
                        canFind(item.title, item.reference, item.category),
                    ),
                  )}
                />
              </Panel>
            </>
          ) : null}
          {tab === "beneficiaries" ? (
            <Panel
              title="All Beneficiaries"
              actions={<OverviewSearch label="Search beneficiaries" value={search} onChange={setSearch} />}
            >
              <AdminTable
                selectable
                label="All beneficiaries"
                columns={recipientColumns}
                rows={all(beneficiaries.filter((item) => canFind(item.name, item.bankName, item.category)))}
              />
            </Panel>
          ) : null}
          {tab === "details" ? (
            <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
              <Panel title="Account Details">
                <div className="grid gap-4 rounded-[20px] border border-border bg-surface p-4">
                  <div>
                    <p className="text-xs text-field-hint">Account Number</p>
                    <p className="mt-1 text-2xl font-medium tabular-nums">
                      {user.salaryAccount ? `••••••${user.salaryAccount.lastFour}` : "Pending"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-field-hint">Account Name</p>
                    <p className="text-sm">{user.name}</p>
                  </div>
                  <div>
                    <p className="text-xs text-field-hint">Bank Name</p>
                    <p className="text-sm">{user.salaryAccount?.bankName ?? "Pending"}</p>
                  </div>
                </div>
                <h3 className="px-3 py-4 text-base font-medium">Other Details</h3>
                <div className="rounded-[20px] border border-border bg-surface px-4">
                  <Details
                    items={[
                      {
                        label: "Salary Amount",
                        value: user.expectedSalary ? compactMoney(user.expectedSalary) : "Not set",
                      },
                      { label: "Phone Number", value: maskedPhone ?? "Not given" },
                      {
                        label: "Government ID",
                        value: kyc ? `${kyc.method.toUpperCase()} ${kyc.maskedIdNumber}` : "Not started",
                      },
                    ]}
                  />
                </div>
              </Panel>
              <Panel title="KYC Verification Checklist">
                <div className="grid gap-3 rounded-[20px] border border-border bg-surface p-4">
                  {kyc ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-medium">Biometric Selfie</h3>
                        <StatusBadge tone={user.kycStatus === "approved" ? "success" : "neutral"}>
                          {user.kycStatus === "approved"
                            ? "Approved"
                            : kyc.faceAttempts
                              ? "Checked"
                              : "Not checked"}
                        </StatusBadge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-medium">{kyc.method.toUpperCase()}</h3>
                        <Verification status={user.kycStatus} />
                      </div>
                    </>
                  ) : (
                    <Verification status={user.kycStatus} />
                  )}
                  <Details items={kycFacts(kyc, maskedPhone).slice(1)} />
                </div>
              </Panel>
            </div>
          ) : null}
        </div>
      </div>
      <Modal
        open={inspection !== null}
        onClose={() => setInspection(null)}
        title={inspection?.title ?? "Details"}
      >
        {inspection ? <Details items={inspection.items} /> : null}
      </Modal>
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
  onSignOut,
  onSubmit,
  errors,
  submitting,
  ...state
}: State &
  AccountForm & {
    name: string;
    email: string;
    createdAt: string;
    phoneNumber: string;
    onSignOut?: () => void;
  }) {
  const staff = useContext(StaffContext);
  const error = (key: string) => (errors?.[key] ? { error: errors[key] } : {});
  return (
    <Frame active="/settings" title="Settings">
      <Content {...state}>
        <div className={`${groupPanel} lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]`}>
          <section className="grid content-start gap-4 self-start rounded-[20px] bg-linear-to-b from-primary-50 to-surface p-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar src={staff.avatarUrl} name={name} size={72} />
              <div className="min-w-0">
                <h2 className="text-2xl font-medium [overflow-wrap:anywhere]">{name}</h2>
                <p className="mt-1 text-sm text-field-hint">{staff.roleLabel}</p>
              </div>
            </div>
            <div className="border-t border-primary-100">
              <Details
                items={[
                  { label: "Account ID", value: email },
                  { label: "Created", value: date(createdAt) },
                ]}
              />
            </div>
            {onSignOut ? (
              <Button variant="outline" className="w-full border border-primary-500" onClick={onSignOut}>
                Sign Out
              </Button>
            ) : null}
          </section>
          <div className="grid min-w-0 gap-1">
            <Panel title="Personal details">
              <form
                className="grid gap-4 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-2"
                onSubmit={handleForm(onSubmit)}
              >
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
                  readOnly
                  {...error("email")}
                />
                <Input
                  label="Phone Number"
                  name="phoneNumber"
                  type="tel"
                  defaultValue={phoneNumber}
                  readOnly
                  {...error("phoneNumber")}
                />
                <Button type="submit" disabled={submitting}>
                  Save changes
                </Button>
              </form>
            </Panel>
            <Panel title="Security">
              <form
                className="grid gap-4 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-2"
                onSubmit={handleForm(onSubmit)}
              >
                <Input
                  className="sm:col-span-2"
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
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  className="w-fit border border-primary-500"
                  disabled={submitting}
                >
                  Change password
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
  onSignOut,
}: AccountForm & {
  recovery?: boolean;
  /**
   * "code": Clerk emailed a sign-in code. "reset": Clerk emailed a password reset code. "two-factor": a code from the
   * authenticator app.
   */
  step?: "code" | "reset" | "two-factor";
  message?: string;
  /** Leaves the two-factor step to sign in as someone else. */
  onSignOut?: () => void;
}) {
  const code = (
    <Input
      label={step === "two-factor" ? "Authenticator or backup code" : "Verification code"}
      name="code"
      inputMode={step === "two-factor" ? "text" : "numeric"}
      autoComplete="one-time-code"
      placeholder="000000"
      required
      {...(errors?.code ? { error: errors.code } : {})}
    />
  );
  return (
    <div className="min-h-dvh bg-surface">
      <div className="flex min-h-dvh flex-col justify-between">
        <header className="flex h-[72px] items-center border-b border-border px-5 sm:px-8">
          <Brand />
        </header>
        <main className="paysplit-page-enter mx-auto w-full max-w-[540px] px-5 py-10 sm:px-6">
          <header className="mb-6 text-center">
            <h1 className="text-2xl font-medium">{recovery ? "Forgot password?" : "Welcome back!"}</h1>
            <p className="mt-1 text-sm text-gray-700">
              {step === "two-factor"
                ? "Enter the 6-digit code from your authenticator app, or a backup code."
                : step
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
              {step === "two-factor" ? (
                <Button type="button" variant="text" className="mt-2 min-h-11 w-full" onClick={onSignOut}>
                  Back to sign in
                </Button>
              ) : null}
            </div>
          </form>
        </main>
        <footer className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3">
            <span>Paysplit 2026</span>
            <a className="text-field-hint underline" href="https://paysplits.vercel.app/terms">
              Terms of Use
            </a>
            <a className="text-field-hint underline" href="https://paysplits.vercel.app/privacy">
              Privacy Policy
            </a>
          </div>
          <p className="flex items-center gap-2 text-gray-700">
            <Image src="/login/global.svg" alt="" width={14} height={14} unoptimized /> English · United
            States
          </p>
        </footer>
      </div>
    </div>
  );
}
