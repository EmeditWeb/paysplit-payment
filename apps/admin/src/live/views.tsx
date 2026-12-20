"use client";

import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import type {
  AdminMember,
  AdminMemberDetail,
  AdminSalary,
  AdminSummary,
  AuditEntry,
  AuditLog,
} from "@paysplit/contracts";
import { Button, type CursorPage, Toast } from "@paysplit/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AdminAuditLog,
  AdminSalaries,
  AdminSettings,
  AdminUserDetail,
  AdminUsers,
  canBePaid,
  type DetailTab,
  type Status,
  type UserFilter,
} from "@/screens/admin";
import { call } from "./api";
import { auditLogPath } from "./audit-path";
import { KycReview } from "./kyc-review";
import { MessageAll } from "./message-all";
import { SetupReminder } from "./setup-reminder";
import { TestPayIn } from "./test-pay-in";

/** Adds later pages under the first one, which came with the page. A new first page starts over. */
function useMore<T>(first: CursorPage<T>, path: string) {
  const { getToken } = useAuth();
  const [more, setMore] = useState<{ first: CursorPage<T>; rows: CursorPage<T> } | null>(null);
  const [loadingMore, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rows = more?.first === first ? more.rows : first;
  async function onLoadMore() {
    if (!rows.nextCursor) return;
    setLoading(true);
    setError("");
    try {
      const next = await call<CursorPage<T>>(
        await getToken(),
        `/v1/admin/${path}${path.includes("?") ? "&" : "?"}cursor=${rows.nextCursor}`,
      );
      setMore({ first, rows: { data: [...rows.data, ...next.data], nextCursor: next.nextCursor } });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const notice = error ? (
    <div className="fixed right-4 bottom-4 z-40">
      <Toast tone="danger" title={error} onDismiss={() => setError("")} />
    </div>
  ) : null;
  return { rows, loadingMore, onLoadMore: () => void onLoadMore(), notice };
}

export function LiveUsers({
  members,
  summary,
  canPay,
  canMessage,
  filter,
  search,
}: {
  members: CursorPage<AdminMember>;
  summary: AdminSummary;
  canPay: boolean;
  canMessage: boolean;
  filter: UserFilter;
  search: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(search);
  const [paying, setPaying] = useState<AdminMember | null>(null);
  const address = (status: UserFilter, text: string) =>
    new URLSearchParams({ ...(status === "all" ? {} : { status }), ...(text ? { search: text } : {}) });
  const { notice, ...list } = useMore(members, `members?${address(filter, search)}`);
  const term = query.trim();
  // The search is in the address, so a list can be shared and Back works. Waits for a pause in typing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only typing starts a search
  useEffect(() => {
    if (term === search) return;
    const timer = setTimeout(() => router.replace(`/users?${address(filter, term)}`, { scroll: false }), 300);
    return () => clearTimeout(timer);
  }, [term]);
  return (
    <>
      <AdminUsers
        {...list}
        users={list.rows}
        summary={summary}
        filter={filter}
        query={query}
        onFilter={(next) => router.replace(`/users?${address(next, term)}`, { scroll: false })}
        onQuery={setQuery}
        onPay={canPay ? setPaying : undefined}
        actions={canMessage ? <MessageAll /> : null}
      >
        <TestPayIn member={paying} onClose={() => setPaying(null)} />
      </AdminUsers>
      {notice}
    </>
  );
}

export function LiveUserDetail({
  detail,
  initial,
  canPay,
  canReview,
  canRemind,
}: {
  detail: AdminMemberDetail;
  initial: DetailTab;
  canPay: boolean;
  canReview: boolean;
  canRemind: boolean;
}) {
  const [tab, setTab] = useState(initial);
  const [paying, setPaying] = useState(false);
  const { member, kyc } = detail;
  return (
    <AdminUserDetail
      detail={detail}
      tab={tab}
      onTab={setTab}
      actions={
        canPay && canBePaid(member) ? <Button onClick={() => setPaying(true)}>Send test salary</Button> : null
      }
    >
      {member.kycStatus === "pending_review" && kyc ? (
        <KycReview member={member} kyc={kyc} canReview={canReview} />
      ) : null}
      {canRemind && detail.unfinished.length ? (
        <SetupReminder memberId={member.id} name={member.name} unfinished={detail.unfinished} />
      ) : null}
      <TestPayIn member={paying ? member : null} onClose={() => setPaying(false)} />
    </AdminUserDetail>
  );
}

export function LiveSalaries({ first }: { first: CursorPage<AdminSalary> }) {
  const { notice, ...list } = useMore(first, "salaries?limit=50");
  return (
    <>
      <AdminSalaries {...list} />
      {notice}
    </>
  );
}

export function LiveAuditLog({
  first,
  section,
  member,
}: {
  first: AuditLog;
  section: string | undefined;
  member: string | undefined;
}) {
  const { notice, ...list } = useMore<AuditEntry>(first, auditLogPath({ section, member }));
  return (
    <>
      <AdminAuditLog {...list} counts={first.counts} section={section} member={member} />
      {notice}
    </>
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
  const { signOut } = useClerk();
  const [status, setStatus] = useState<Status>("default");
  const [message, setMessage] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>();
  const [submitting, setSubmitting] = useState(false);
  return (
    <AdminSettings
      {...props}
      onSignOut={() => void signOut({ redirectUrl: "/sign-in" })}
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
