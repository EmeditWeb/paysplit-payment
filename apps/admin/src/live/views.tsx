"use client";

import { useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdminOverview,
  AdminSettings,
  AdminUserDetail,
  AdminUsers,
  type DetailTab,
  type Status,
  type Summary,
  type UserFilter,
} from "@/screens/admin";
import type { Employee } from "@/screens/types";

const empty = { data: [], nextCursor: null };

export function LiveOverview(props: {
  greeting: string;
  name: string;
  createdAt: string;
  summary: Summary;
  members: Employee[];
}) {
  const { members, ...rest } = props;
  return (
    <AdminOverview
      {...rest}
      users={{ data: members.slice(0, 10), nextCursor: null }}
      activity={empty}
      status="default"
      onRetry={() => undefined}
    />
  );
}

export function LiveUsers({
  members,
  summary,
  canPay,
}: {
  members: Employee[];
  summary: Summary;
  canPay: boolean;
}) {
  const [filter, setFilter] = useState<UserFilter>("all");
  const [query, setQuery] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const rows = members.filter(
    (user) =>
      (filter === "all" ||
        (filter === "verified" ? user.verification === "verified" : user.verification !== "verified")) &&
      `${user.name} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <AdminUsers
        users={{ data: rows, nextCursor: null }}
        summary={summary}
        selected={members.find((user) => user.id === id) ?? null}
        onSelect={setId}
        filter={filter}
        query={query}
        onFilter={setFilter}
        onQuery={setQuery}
        status="default"
        onRetry={() => undefined}
        onLoadMore={() => undefined}
        submitting={false}
        onPay={() => {
          setId(null);
          // Test pay-ins need the salary account provider; the role check is already real.
          setNotice(
            canPay
              ? "Test pay-ins go live once salary accounts are issued."
              : "Only admins can send test pay-ins.",
          );
        }}
      />
      {notice ? (
        <div className="fixed right-4 bottom-4 z-40">
          <Toast tone="info" title={notice} onDismiss={() => setNotice("")} />
        </div>
      ) : null}
    </>
  );
}

export function LiveUserDetail({ user, initial }: { user: Employee; initial: DetailTab }) {
  const [tab, setTab] = useState(initial);
  return (
    <AdminUserDetail
      user={user}
      tab={tab}
      onTab={setTab}
      status="default"
      onRetry={() => undefined}
      activity={empty}
      wallets={empty}
      splitRules={empty}
      beneficiaries={empty}
    />
  );
}

// Clerk names bad fields by API name; the screen uses form field names.
const fieldNames: Record<string, string> = {
  current_password: "currentPassword",
  new_password: "newPassword",
  password: "newPassword",
  first_name: "firstName",
  last_name: "lastName",
};
const text = (values: Record<string, FormDataEntryValue | boolean>, name: string) =>
  String(values[name] ?? "").trim();

export function LiveSettings(props: { name: string; email: string; createdAt: string; phoneNumber: string }) {
  const router = useRouter();
  const { user } = useUser();
  const [status, setStatus] = useState<Status>("default");
  const [message, setMessage] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>();
  const [submitting, setSubmitting] = useState(false);
  return (
    <AdminSettings
      {...props}
      status={status}
      {...(message ? { message } : {})}
      {...(errors ? { errors } : {})}
      onRetry={() => setStatus("default")}
      submitting={submitting}
      onSubmit={async (values) => {
        if (!user) return;
        setErrors(undefined);
        // Both forms on the screen share this handler; the password form is the one with newPassword.
        const password = "newPassword" in values;
        if (password && text(values, "newPassword") !== text(values, "confirmPassword"))
          return setErrors({ confirmPassword: "The passwords don't match." });
        setSubmitting(true);
        try {
          if (password) {
            await user.updatePassword({
              currentPassword: text(values, "currentPassword"),
              newPassword: text(values, "newPassword"),
            });
            setMessage("Password updated");
          } else {
            await user.update({ firstName: text(values, "firstName"), lastName: text(values, "lastName") });
            setMessage("Profile saved");
            router.refresh();
          }
          setStatus("success");
        } catch (error) {
          const first = isClerkAPIResponseError(error) ? error.errors[0] : undefined;
          const field = fieldNames[String(first?.meta?.paramName)];
          if (first && field) setErrors({ [field]: first.longMessage ?? first.message });
          else {
            setMessage(first?.longMessage ?? "Something went wrong. Please try again.");
            setStatus("error");
          }
        } finally {
          setSubmitting(false);
        }
      }}
    />
  );
}
