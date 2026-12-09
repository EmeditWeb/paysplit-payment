import { auth } from "@clerk/nextjs/server";
import { canTransact } from "@paysplit/contracts";
import type { ReactNode } from "react";
import { loadMember } from "@/live/account";
import { MemberProvider } from "@/screens/shared";

// Every page in this group belongs to a signed-in member; anyone else is sent to sign in.
// Money actions stay locked until the member has finished KYC and setup.
export default async function MemberLayout({ children }: { children: ReactNode }) {
  await auth.protect();
  const member = await loadMember();
  return (
    <MemberProvider
      value={{
        name: `${member.firstName} ${member.lastName}`.trim(),
        avatarUrl: member.avatarUrl,
        locked: !canTransact(member.onboarding),
      }}
    >
      {children}
    </MemberProvider>
  );
}
