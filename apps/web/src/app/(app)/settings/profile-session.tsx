"use client";

import { useClerk } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { ProfileIdentityProvider } from "@/screens/profile-identity";

export function ProfileSession({
  accountId,
  canSetMobileNumber,
  username,
  usernameChangeableAt,
  suggestions,
  children,
}: {
  accountId: string | undefined;
  canSetMobileNumber: boolean;
  username: string | undefined;
  usernameChangeableAt: string | null;
  suggestions: string[];
  children: ReactNode;
}) {
  const { signOut } = useClerk();
  return (
    <ProfileIdentityProvider
      value={{
        accountId,
        canSetMobileNumber,
        username,
        usernameChangeableAt,
        usernameSuggestions: suggestions,
        onSignOut: () => signOut({ redirectUrl: "/sign-in" }),
      }}
    >
      {children}
    </ProfileIdentityProvider>
  );
}
