"use client";

import { createContext, type ReactNode, useContext } from "react";

type ProfileIdentity = {
  accountId?: string | undefined;
  canSetMobileNumber?: boolean;
  username?: string | undefined;
  usernameSuggestions?: string[];
  onSignOut?: () => void | Promise<void>;
  onManageSecurity?: () => void;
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
