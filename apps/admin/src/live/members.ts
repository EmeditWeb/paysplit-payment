import { auth } from "@clerk/nextjs/server";
import type {
  AdminMember,
  AdminMemberDetail,
  AdminSalary,
  AdminSummary,
  AuditLog,
} from "@paysplit/contracts";
import type { CursorPage } from "@paysplit/ui";
import { apiUrl } from "./api";

/** Reads from the API as the signed-in member of staff. null when there is no such thing; anything else throws. */
async function load<T>(path: string): Promise<T | null> {
  const token = await (await auth()).getToken();
  const res = await fetch(`${apiUrl}/v1/admin/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The API answered ${res.status} for ${path.split("?")[0]}`);
  return (await res.json()) as T;
}
async function must<T>(path: string): Promise<T> {
  const found = await load<T>(path);
  if (!found) throw new Error(`The API has no ${path.split("?")[0]}`);
  return found;
}

export const loadSummary = () => must<AdminSummary>("summary");
export const loadMembers = (query: URLSearchParams) =>
  must<CursorPage<AdminMember>>(`members?${query.toString()}`);
export const loadMember = (id: string) => load<AdminMemberDetail>(`members/${encodeURIComponent(id)}`);
export const loadSalaries = (limit: number) => must<CursorPage<AdminSalary>>(`salaries?limit=${limit}`);

import { auditLogPath } from "./audit-path";

export const loadAuditLog = (filter: { section?: string | undefined; member?: string | undefined }) =>
  must<AuditLog>(auditLogPath(filter));
