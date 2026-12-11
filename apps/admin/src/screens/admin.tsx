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
  WalletSymbol,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { createContext, type FormEvent, type ReactNode, useContext, useState } from "react";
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
  { href: "/salaries", label: "Salaries" },
  { href: "/audit", label: "Audit Log" },
  { href: "/settings", label: "Settings" },
];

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
    <div className="min-h-dvh bg-canvas text-charcoal">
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
            className="col-span-2 row-start-2 grid grid-cols-5 md:col-span-1 md:col-start-2 md:row-start-1 md:flex"
          >
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === active ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center border-b-2 px-1 text-center text-xs md:h-[63px] md:px-3 md:text-sm ${focus} ${href === active ? "border-primary-500 font-semibold" : "border-transparent hover:bg-gray-50"}`}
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
    <ScrollReveal className="min-w-0 rounded-[20px] border border-border bg-surface p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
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
function Stats({ summary, includePaid }: { summary: AdminSummary; includePaid?: boolean }) {
  const totals = [
    { label: "Total Users", value: summary.total, detail: "Enrolled Employees" },
    {
      label: "Verified Users",
      value: summary.verified,
      detail: summary.total
        ? `${formatPercent(Math.round((summary.verified * 10_000) / summary.total))} verification rate`
        : "KYC complete",
    },
    {
      label: "Waiting for Review",
      value: summary.inReview,
      detail: summary.inReview ? "Open the review list" : "No one needs a decision",
      href: "/users?status=review",
    },
  ];
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${includePaid ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
      {totals.map((item) => (
        <StaffMetric key={item.label} {...item} />
      ))}
      {includePaid ? (
        <StaffMetric
          label="Total Salary Paid"
          value={formatMoney(summary.salaryReceived)}
          detail="Confirmed into salary accounts"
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
}: {
  label: string;
  value: ReactNode;
  detail?: string | undefined;
  href?: string;
}) {
  return (
    <article className="flex min-h-[168px] min-w-0 flex-col rounded-[20px] bg-linear-to-b from-primary-50 to-canvas p-5">
      <h2 className="text-sm font-medium">{label}</h2>
      <div className="mt-auto min-w-0 pt-4">
        <p className="text-[clamp(1.25rem,2vw,2rem)] leading-tight font-semibold tabular-nums [overflow-wrap:anywhere]">
          {value}
        </p>
        {detail ? (
          <p className="mt-1 text-xs text-field-hint">
            {href ? (
              <Link href={href} className={`text-primary-700 hover:underline ${focus}`}>
                {detail}
              </Link>
            ) : (
              detail
            )}
          </p>
        ) : null}
      </div>
    </article>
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
        <span className="capitalize">{status}</span>
      </StatusBadge>
    ),
  },
  { key: "money", label: "Amount", render: ({ money }) => formatMoney(money) },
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
  test_salary_started: "Started a test salary",
} as const satisfies Record<AuditEntry["action"], string>;
const timeOf = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  dateStyle: "medium",
  timeStyle: "short",
});
const auditColumns: TableColumn<AuditEntry>[] = [
  { key: "date", label: "When", render: ({ createdAt }) => timeOf.format(new Date(createdAt)) },
  { key: "actor", label: "Who", render: ({ actor }) => actor },
  { key: "action", label: "What", primary: true, render: ({ action }) => auditLabels[action] },
  {
    key: "member",
    label: "Member",
    render: ({ member }) => (
      <Link
        className={`inline-flex min-h-11 items-center text-primary-700 ${focus}`}
        href={`/users/${member.id}`}
      >
        {member.name}
      </Link>
    ),
  },
  { key: "detail", label: "Detail", render: ({ detail }) => detail ?? "None" },
];

type Paged<T> = { rows: CursorPage<T>; onLoadMore: () => void; loadingMore: boolean };
export function AdminSalaries(props: Paged<AdminSalary>) {
  return (
    <Frame active="/salaries" title="Salaries">
      <Panel title="All Salary Payments">
        <DataTable
          label="All salary payments"
          columns={salaryColumns}
          {...props}
          emptyState={<EmptyState title="No salary payments yet" />}
        />
      </Panel>
    </Frame>
  );
}
export function AdminAuditLog(props: Paged<AuditEntry>) {
  return (
    <Frame active="/audit" title="Audit Log">
      <Panel title="What staff did">
        <DataTable
          label="Audit log"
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
        className={`h-11 max-w-36 rounded-lg border border-border bg-surface px-3 text-sm ${focus}`}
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
  const visibleUsers = {
    ...users,
    data: users.data.filter(({ name, email }) =>
      `${name} ${email}`.toLowerCase().includes(userSearch.trim().toLowerCase()),
    ),
  };
  const visibleSalaries = {
    ...salaries,
    data: salaries.data.filter(({ reference, member }) =>
      `${reference} ${member.name}`.toLowerCase().includes(salarySearch.trim().toLowerCase()),
    ),
  };
  return (
    <Frame active="/" title={`${greeting}, ${name}!`} subtitle={date(createdAt)}>
      <div className="grid gap-5">
        <Stats summary={summary} includePaid />
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="Recent Users"
            actions={
              <OverviewSearch label="Search recent users" value={userSearch} onChange={setUserSearch} />
            }
          >
            <DataTable
              label="Recent users"
              columns={firstColumns}
              rows={visibleUsers}
              emptyState={<EmptyState title="No recent users found" />}
            />
            <div className="flex justify-end">
              <Link
                href="/users"
                className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
              >
                View Full List
              </Link>
            </div>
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
            <DataTable
              label="Recent salary payments"
              columns={salaryColumns.filter(({ key }) => key !== "allocated")}
              rows={visibleSalaries}
              emptyState={
                <EmptyState title={salarySearch ? "No matching payments" : "No salary payments yet"} />
              }
            />
            <div className="flex justify-end">
              <Link
                href="/salaries"
                className={`inline-flex min-h-11 items-center text-sm text-primary-700 ${focus}`}
              >
                View Full List
              </Link>
            </div>
          </Panel>
        </div>
      </div>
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
    { key: "payday", label: "Pay Date", render: ({ payday }) => payday ?? "Not set" },
    {
      key: "salary",
      label: "Salary Amount",
      render: ({ expectedSalary }) => (expectedSalary ? formatMoney(expectedSalary) : "Not set"),
    },
    ...(onPay
      ? [
          {
            key: "action",
            label: "Action",
            render: (member: AdminMember) => (
              <Button size="sm" disabled={!canBePaid(member)} onClick={() => onPay(member)}>
                Pay salary
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <Frame active="/users" title="Users">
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
                  placeholder="Name, email or account ID"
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
            loadingMore={loadingMore}
            emptyState={<EmptyState title="No matching employees" />}
          />
        </Panel>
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
    { key: "category", label: "Category", render: ({ category }) => category },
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
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StaffMetric
            label="Active Wallet"
            value={wallets.length}
            detail={
              wallets.length
                ? `Cumulative balance: ${formatMoney({ amountMinor: wallets.reduce((total, wallet) => total + wallet.balance.amountMinor, 0), currency: "NGN" })}`
                : undefined
            }
          />
          <StaffMetric label="Saved Beneficiaries" value={beneficiaries.length} />
          <StaffMetric
            label="Active Split Rule"
            value={rules.filter((rule) => rule.status === "active").length}
          />
          <StaffMetric
            label="Expected Salary Date"
            value={user.payday ? `Day ${user.payday} of the month` : "Not set"}
          />
        </div>
        <Tabs items={userTabs} value={tab} onChange={onTab} label="Employee details" />
        <div key={tab} className="paysplit-swap grid min-w-0 gap-5">
          {tab === "activity" ? (
            <Panel title="Financial Activity">
              <DataTable label="Financial activity" columns={activityColumns} rows={all(transactions)} />
            </Panel>
          ) : null}
          {tab === "rules" ? (
            <Panel title="All Split Rules">
              <DataTable label="All split rules" columns={ruleColumns} rows={all(rules)} />
            </Panel>
          ) : null}
          {tab === "wallets" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                {wallets.map((wallet) => {
                  const progress = wallet.target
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
                          <progress
                            className="w-full accent-primary-600"
                            max={10000}
                            value={Math.min(10000, progress)}
                            aria-label={`${wallet.name} target progress`}
                          />
                          <p className="mt-1 text-right text-xs">{formatPercent(progress)}</p>
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
              <Panel title="All Wallet Activity">
                <DataTable
                  label="Wallet activity"
                  columns={activityColumns}
                  rows={all(transactions.filter(({ type }) => type === "wallet"))}
                />
              </Panel>
            </>
          ) : null}
          {tab === "beneficiaries" ? (
            <Panel title="All Beneficiaries">
              <DataTable label="All beneficiaries" columns={recipientColumns} rows={all(beneficiaries)} />
            </Panel>
          ) : null}
          {tab === "details" ? (
            <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
              <Panel title="Account Details">
                <Details
                  items={[
                    {
                      label: "Account Number",
                      value: user.salaryAccount ? `••••••${user.salaryAccount.lastFour}` : "Pending",
                    },
                    { label: "Account Name", value: user.name },
                    { label: "Bank Name", value: user.salaryAccount?.bankName ?? "Pending" },
                    {
                      label: "Salary Amount",
                      value: user.expectedSalary ? formatMoney(user.expectedSalary) : "Not set",
                    },
                  ]}
                />
              </Panel>
              <Panel title="KYC Verification Checklist">
                <Details
                  items={[
                    {
                      label: "Overall verification",
                      value: <Verification status={user.kycStatus} />,
                    },
                    ...kycFacts(kyc, maskedPhone),
                  ]}
                />
              </Panel>
            </div>
          ) : null}
        </div>
      </div>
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
          <Panel title="Profile">
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 p-4">
              <Avatar src={staff.avatarUrl} name={name} size={64} />
              <div className="min-w-0">
                <p className="text-xl font-semibold [overflow-wrap:anywhere]">{name}</p>
                <StatusBadge tone="info">{staff.roleLabel}</StatusBadge>
              </div>
            </div>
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
    <div className="flex min-h-dvh bg-canvas p-3 sm:p-5">
      <div className="flex flex-1 flex-col justify-between rounded-[20px] bg-white">
        <header className="flex h-[72px] items-center border-b border-border px-5 sm:px-8">
          <Brand />
        </header>
        <main className="paysplit-page-enter mx-auto w-full max-w-[442px] px-5 py-10 sm:px-6">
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
