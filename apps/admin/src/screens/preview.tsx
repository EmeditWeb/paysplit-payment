"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminLogin,
  AdminOverview,
  AdminSettings,
  AdminUserDetail,
  AdminUsers,
  type DetailTab,
  type Status,
  type UserFilter,
} from "./admin";
import { activity, adminRules, type Employee, employees, ngn, today, walletSummary } from "./fixtures";

const summary = { total: 129, verified: 72, pending: 14, paid: ngn(285000000) };
const recipient = {
  id: "bd4a36f9-1c7b-465d-86fa-ca6017918410",
  name: "Funke Adebayo",
  bank: "Zenith Bank PLC",
  lastFour: "4857",
  category: "Food & Drinks",
};
const cursorPage = <T,>(data: T[], nextCursor: string | null = null) => ({ data, nextCursor });
function useView(initial: Status) {
  const [status, setStatus] = useState(initial);
  return { status, onRetry: () => setStatus("default"), onDone: () => setStatus("success") };
}

export function OverviewPreview({ status }: { status: Status }) {
  const state = useView(status);
  return (
    <AdminOverview
      name="Marcus"
      createdAt={today}
      summary={summary}
      users={cursorPage(employees)}
      activity={cursorPage(activity)}
      status={state.status}
      onRetry={state.onRetry}
    />
  );
}
export function UsersPreview({ status, pay }: { status: Status; pay: boolean }) {
  const state = useView(status);
  const [filter, setFilter] = useState<UserFilter>("all");
  const [query, setQuery] = useState("");
  const [size, setSize] = useState(2);
  const [id, setId] = useState<string | null>(pay ? (employees[0]?.id ?? null) : null);
  const [message, setMessage] = useState("");
  const rows = employees.filter(
    (user) =>
      (filter === "all" ||
        (filter === "verified" ? user.verification === "verified" : user.verification !== "verified")) &&
      `${user.name} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <AdminUsers
      users={cursorPage(rows.slice(0, size), rows.length > size ? (rows[size - 1]?.id ?? null) : null)}
      summary={summary}
      selected={employees.find((user) => user.id === id) ?? null}
      onSelect={setId}
      filter={filter}
      query={query}
      onFilter={setFilter}
      onQuery={setQuery}
      status={state.status}
      onRetry={state.onRetry}
      onLoadMore={() => setSize(size + 2)}
      submitting={false}
      onPay={() => {
        setId(null);
        setMessage("Test pay-in reviewed for this preview.");
        state.onDone();
      }}
      {...(message ? { message } : {})}
    />
  );
}
export function UserDetailPreview({
  status,
  user,
  initial,
}: {
  status: Status;
  user: Employee;
  initial: DetailTab;
}) {
  const state = useView(status);
  const [tab, setTab] = useState(initial);
  return (
    <AdminUserDetail
      user={user}
      tab={tab}
      onTab={setTab}
      status={state.status}
      onRetry={state.onRetry}
      activity={cursorPage(activity)}
      wallets={cursorPage(walletSummary)}
      splitRules={cursorPage(adminRules)}
      beneficiaries={cursorPage([recipient])}
    />
  );
}
export function SettingsPreview({ status }: { status: Status }) {
  const state = useView(status);
  return (
    <AdminSettings
      name="Marcus Vance"
      email="marcus@example.com"
      createdAt="2025-01-15T13:00:00Z"
      phoneNumber="+234 803 456 7890"
      status={state.status}
      onRetry={state.onRetry}
      onSubmit={state.onDone}
      submitting={false}
    />
  );
}
export function LoginPreview({ recovery }: { recovery?: boolean }) {
  const router = useRouter();
  return (
    <AdminLogin
      {...(recovery ? { recovery } : {})}
      onSubmit={() => router.push(recovery ? "/sign-in" : "/")}
      submitting={false}
    />
  );
}
