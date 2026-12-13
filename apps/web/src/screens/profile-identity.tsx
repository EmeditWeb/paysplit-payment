"use client";

import { createContext, type ReactNode, useContext } from "react";

type ProfileIdentity = {
  accountId?: string | undefined;
  canSetMobileNumber?: boolean;
  username?: string | undefined;
  usernameSuggestions?: string[];
  /** From the server: while set, the username can't be changed. */
  usernameChangeableAt?: string | null;
  onSignOut?: () => void | Promise<void>;
};

const ProfileIdentityContext = createContext<ProfileIdentity>({});
export const useProfileIdentity = () => useContext(ProfileIdentityContext);
export function ProfileIdentityProvider({
  value,
  children,
}: {
  value: ProfileIdentity;
  children: ReactNode;
}) {
  return <ProfileIdentityContext value={value}>{children}</ProfileIdentityContext>;
}
