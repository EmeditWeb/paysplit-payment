import { avatarUrlFrom } from "@paysplit/contracts";
import type { ReactNode } from "react";
import { requireStaff } from "@/auth/staff";
import { StaffBell } from "@/live/bell";
import { LiveUpdates } from "@/live/realtime";
import { StaffProvider } from "@/screens/admin";

const roleLabels = { admin: "Admin", support: "Support", customer: "Member" } as const;

// The whole console is staff only. Pages that need more (paying in, managing roles) check again.
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const { user, role } = await requireStaff();
  return (
    <StaffProvider
      value={{
        name: [user.firstName, user.lastName].filter(Boolean).join(" ") || "Staff",
        avatarUrl: avatarUrlFrom(user.publicMetadata),
        roleLabel: roleLabels[role],
        bell: <StaffBell />,
      }}
    >
      <LiveUpdates />
      {children}
    </StaffProvider>
  );
}
