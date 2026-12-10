"use client";

import { useClerk } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { ProfileIdentityProvider } from "@/screens/profile-identity";

export function ProfileSession({
  accountId,
  username,
  suggestions,
  children,
}: {
  accountId: string | undefined;
  username: string | undefined;
  suggestions: string[];
  children: ReactNode;
}) {
  const { signOut, openUserProfile } = useClerk();
  return (
    <ProfileIdentityProvider
      value={{
        accountId,
        username,
        usernameSuggestions: suggestions,
        onSignOut: () => signOut({ redirectUrl: "/sign-in" }),
        onManageSecurity: () => openUserProfile(),
      }}
    >
      {children}
    </ProfileIdentityProvider>
  );
}
