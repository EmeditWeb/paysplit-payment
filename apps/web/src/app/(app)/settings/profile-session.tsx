"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { ProfileIdentityProvider } from "@/screens/profile-identity";

export function ProfileSession({ children }: { children: ReactNode }) {
  const { signOut, openUserProfile } = useClerk();
  const { user } = useUser();
  return (
    <ProfileIdentityProvider
      value={{
        accountId: user?.id,
        username: user?.username ?? undefined,
        onSignOut: () => signOut({ redirectUrl: "/sign-in" }),
        onManageSecurity: () => openUserProfile(),
      }}
    >
      {children}
    </ProfileIdentityProvider>
  );
}
