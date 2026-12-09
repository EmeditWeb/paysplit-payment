import { clerkClient, type User } from "@clerk/nextjs/server";
import { avatarUrlFrom, roleFrom } from "@paysplit/contracts";
import type { Summary } from "@/screens/admin";
import type { Employee } from "@/screens/types";

const zero = { amountMinor: 0, currency: "NGN" } as const;
const fullName = (user: User) =>
  [user.firstName, user.lastName].filter(Boolean).join(" ") || "Unnamed member";

/** Until KYC, salary accounts and split runs are stored, a member is only what Clerk knows. */
function toEmployee(user: User): Employee {
  return {
    id: user.id,
    name: fullName(user),
    email: user.primaryEmailAddress?.emailAddress ?? "",
    country: "Not provided",
    createdAt: new Date(user.createdAt).toISOString(),
    verification: "unverified",
    payday: 0,
    salary: zero,
    paid: zero,
    salaryAccount: null,
    avatarUrl: avatarUrlFrom(user.publicMetadata),
  };
}

// shortcut: one page of 100 newest accounts; move to cursor pagination when users live in our database.
export async function listMembers(): Promise<{ members: Employee[]; summary: Summary }> {
  const { data } = await (await clerkClient()).users.getUserList({ limit: 100, orderBy: "-created_at" });
  const members = data.filter((user) => roleFrom(user.publicMetadata) === "customer").map(toEmployee);
  return { members, summary: { total: members.length, verified: 0, pending: 0, paid: zero } };
}

export async function findMember(id: string): Promise<Employee | null> {
  try {
    const user = await (await clerkClient()).users.getUser(id);
    return roleFrom(user.publicMetadata) === "customer" ? toEmployee(user) : null;
  } catch {
    return null;
  }
}
