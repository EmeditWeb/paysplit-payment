"use client";

import {
  Avatar,
  Button,
  type CursorPage,
  formatMoney,
  Input,
  Modal,
  StatusBadge,
  WalletSymbol,
} from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { BiometricsScreen, type BiometricsScreenProps } from "./biometrics-screen";
import type { Account, Wallet } from "./fixtures";
import {
  MobileAccountDetails,
  MobileDevices,
  MobileNotificationPreferences,
  MobileProfileDetails,
} from "./mobile-profile-panels";
import { MobileSettingsMenu, ProfileMenuIcon } from "./mobile-settings-menu";
import { ProductGuide, ReplayGuides } from "./product-guide";
import { useProfileIdentity } from "./profile-identity";
import { securityOutline } from "./security-ui";
import {
  Details,
  type Field,
  type FormContract,
  formatDate,
  Panel,
  ScreenContent,
  ScreenForm,
  type ScreenState,
  useMember,
  WebFrame,
} from "./shared";
import { ThemeToggle } from "./theme-toggle";
import { TwoFactorScreen, type TwoFactorScreenProps } from "./two-factor-screen";
import { UsernameField, UsernameSummary } from "./username-field";

const tabs = [
  { key: "profile", label: "Personal details" },
  { key: "security", label: "Security" },
  { key: "notifications", label: "Notifications" },
  { key: "devices", label: "Devices" },
  { key: "salary", label: "Salary income source" },
] as const;
const securitySections = {
  "two-factor": { label: "Two-factor authentication", icon: "mfa" },
  biometrics: { label: "Biometrics", icon: "biometrics" },
};
export type SecuritySection = keyof typeof securitySections;
export type SettingsTab = (typeof tabs)[number]["key"];
/** A part of the profile a link can open directly, such as a reminder to choose a username. */
export type ProfileSection = "photo" | "username";
const mobileTitles: Record<SettingsTab, string> = {
  profile: "Profile Details",
  security: "Password",
  notifications: "Notification",
  devices: "Device Management",
  salary: "Salary Income Source",
};
export type Profile = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  createdAt: string;
  employerName: string;
  payday: number | null;
  monthlySalary: AccountMoney;
};
type AccountMoney = Parameters<typeof formatMoney>[0];
export type Device = { id: string; name: string; location: string; createdAt: string; current: boolean };
export type SettingsProps = FormContract &
  ScreenState & {
    profile: Profile;
    salaryAccount: Account;
    wallets: CursorPage<Wallet>;
    devices: CursorPage<Device>;
    tab: SettingsTab;
    section?: ProfileSection | undefined;
    onTabChange: (tab: SettingsTab) => void;
    onRevoke: (id: string) => void | Promise<void>;
    onPreferenceChange: (key: string, checked: boolean) => void;
    preferences: Record<string, boolean>;
    openAccount: boolean;
    onAccountChange: (open: boolean) => void;
    /** Verification tier label, worked out from the member's KYC stage. */
    tier: string;
    onPhotoChange: (file: File) => void;
    photoUploading: boolean;
    onPaymentPin?: () => void;
    securitySettings?: { twoFactor?: TwoFactorScreenProps; biometrics?: BiometricsScreenProps };
  };
const security: Field[] = [
  {
    name: "currentPassword",
    label: "Current Password",
    type: "password",
    autoComplete: "current-password",
    placeholder: "Enter current password",
  },
  {
    name: "newPassword",
    label: "New Password",
    type: "password",
    autoComplete: "new-password",
    placeholder: "Enter new password",
  },
  {
    name: "confirmPassword",
    label: "Confirm New Password",
    type: "password",
    autoComplete: "new-password",
    placeholder: "Re-enter new password",
  },
];

export function SettingsScreen({
  profile,
  salaryAccount,
  wallets,
  devices,
  tab,
  section,
  onTabChange,
  onRevoke,
  onPreferenceChange,
  preferences,
  openAccount,
  onAccountChange,
  onSubmit,
  errors,
  submitting,
  tier,
  onPhotoChange,
  photoUploading,
  securitySettings,
  onPaymentPin,
  ...state
}: SettingsProps) {
  const member = useMember();
  const identity = useProfileIdentity();
  const [action, setAction] = useState<"logout" | "logout-others" | "delete" | Device | null>(null);
  const [securitySection, setSecuritySection] = useState<SecuritySection | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const [noticeGroup, setNoticeGroup] = useState<"push" | "sms" | "email">("push");
  const photoInput = useRef<HTMLInputElement>(null);
  const [mobileView, setMobileView] = useState<"details" | "username" | null>(
    section === "username" ? "username" : section === "photo" || tab !== "profile" ? "details" : null,
  );
  const mobileUsernameId = useId();
  const desktopUsernameId = useId();
  // A member with a username sees it and the 6-month rule first; the box opens only from "Change username".
  const [usernameEditing, setUsernameEditing] = useState(section === "username" && !identity.username);
  const photoButtonId = useId();
  // Arriving from a link to one section puts the cursor there. The phone and desktop forms are both on the page, and
  // only the one that shows can take focus.
  useEffect(() => {
    if (section === "photo") document.getElementById(photoButtonId)?.focus();
    if (section === "username")
      for (const id of [desktopUsernameId, mobileUsernameId]) document.getElementById(id)?.focus();
  }, [section, desktopUsernameId, mobileUsernameId, photoButtonId]);
  const { firstName, lastName, email, phoneNumber, employerName, payday, monthlySalary } = profile;
  const profileFields: Field[] = [
    { name: "firstName", label: "First name", initial: firstName, autoComplete: "given-name" },
    { name: "lastName", label: "Last name", initial: lastName, autoComplete: "family-name" },
    { name: "username", label: "Username" },
    { name: "email", label: "Email address", initial: email, type: "email", autoComplete: "email" },
    { name: "phoneNumber", label: "Phone Number", initial: phoneNumber, type: "tel", autoComplete: "tel" },
  ];
  const salaryFields: Field[] = [
    { name: "employerName", label: "Employer", initial: employerName },
    {
      name: "payday",
      label: "Expected Payday",
      initial: payday ? String(payday) : "",
      format: "dayOfMonth",
    },
    {
      name: "monthlySalary",
      label: "Monthly Salary Amount (₦)",
      initial: (monthlySalary.amountMinor / 100).toFixed(2),
      format: "money",
    },
  ];
  const form = { onSubmit, submitting, ...(errors ? { errors } : {}) };
  const copyValue = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyMessage(`${label} copied`);
    } catch {
      setCopyMessage(`Could not copy ${label.toLowerCase()}`);
    }
  };
  const copyButton = (value: string, label: string) => (
    <button
      type="button"
      aria-label={`Copy ${label.toLowerCase()}`}
      title={`Copy ${label.toLowerCase()}`}
      onClick={() => void copyValue(value, label)}
      className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-primary-600"
    >
      <ProfileMenuIcon name="copy" />
    </button>
  );
  const deskPanel = "md:rounded-[24px] md:border-0 md:bg-gray-50 md:p-2 md:[&>div:first-child]:px-4";
  const deskBox = "min-w-0 rounded-[20px] border border-border bg-surface p-4";
  const selectMobile = (next: SettingsTab) => {
    onTabChange(next);
    setMobileView("details");
  };
  const openUsername = () => {
    flushSync(() => {
      onTabChange("profile");
      setMobileView("username");
      setUsernameEditing(!identity.username);
    });
    // Keep focus within the tap event so phones can open their keyboard.
    if (!identity.username) document.getElementById(mobileUsernameId)?.focus();
  };
  // Until we know which device this is, offer none, so it can never be signed out by mistake.
  const otherDevices = devices.data.some((device) => device.current)
    ? devices.data.filter((device) => !device.current)
    : [];
  const openAction = (next: NonNullable<typeof action>) => {
    setActionError("");
    setAction(next);
  };
  async function confirmAction() {
    setActionBusy(true);
    try {
      if (action === "logout-others") {
        // This device always stays signed in.
        for (const device of otherDevices) await onRevoke(device.id);
      } else if (action === "logout") await identity.onSignOut?.();
      else if (action && typeof action === "object") await onRevoke(action.id);
      setAction(null);
    } catch (error) {
      setActionError(
        (error instanceof Error && error.message) || "The request could not be completed. Try again.",
      );
    } finally {
      setActionBusy(false);
    }
  }
  const actionTitle =
    action === "delete"
      ? "Delete Account"
      : action === "logout-others"
        ? "Log Out Other Devices"
        : typeof action === "object" && action
          ? "Remove device"
          : "Logout";
  return (
    <div className="paysplit-profile-screen">
      <WebFrame
        title="Profile & Settings"
        mobile={{
          title: mobileView === "username" ? "Username" : mobileView ? mobileTitles[tab] : "Profile",
          ...(mobileView
            ? {
                back: () => {
                  onTabChange("profile");
                  setMobileView(null);
                },
              }
            : {}),
          hideNavigation: true,
          actions: mobileView ? null : <ThemeToggle />,
          leadingAction: mobileView ? null : (
            <Link
              href="/dashboard"
              aria-label="Back to Home"
              className="grid size-11 place-items-center rounded-full border border-border bg-surface focus-visible:outline-2 focus-visible:outline-primary-600"
            >
              <Image src="/foundations/home-active.svg" alt="" width={20} height={20} unoptimized />
            </Link>
          ),
        }}
      >
        <ScreenContent {...state}>
          <ProductGuide name={tab} />
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) onPhotoChange(file);
            }}
          />

          {!mobileView ? (
            <MobileSettingsMenu
              profile={profile}
              avatarUrl={member.avatarUrl}
              onAccountDetails={() => onAccountChange(true)}
              onSelect={selectMobile}
              onUsername={openUsername}
              onLogout={() => openAction("logout")}
              onDelete={() => openAction("delete")}
              onSecurity={setSecuritySection}
              onPaymentPin={onPaymentPin}
            />
          ) : null}
          <div
            className={`${mobileView ? "grid" : "hidden md:grid"} gap-4 md:rounded-[30px] md:border md:border-border md:bg-surface md:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]`}
          >
            <aside className="hidden min-w-0 content-start gap-4 md:grid">
              <section className="grid gap-4 rounded-[20px] bg-linear-to-b from-primary-50 to-surface p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <Avatar src={member.avatarUrl} name={`${firstName} ${lastName}`} size={72} />
                  <div className="min-w-0">
                    <h2 className="text-[clamp(1.25rem,2.3vw,1.75rem)] font-medium [overflow-wrap:anywhere]">
                      {firstName} {lastName}
                    </h2>
                    <p className="mt-1 text-sm text-field-hint">
                      {tier}
                      {identity.username ? ` · @${identity.username}` : ""}
                    </p>
                  </div>
                </div>
                <dl className="grid gap-2 border-t border-primary-100 pt-3 text-sm">
                  <div className="flex items-center justify-between gap-2" data-guide-anchor="account-id">
                    <dt className="text-field-hint">Account ID</dt>
                    <dd className="flex min-w-0 items-center gap-1 font-medium">
                      <span className="[overflow-wrap:anywhere]">{identity.accountId ?? "Unavailable"}</span>
                      {identity.accountId ? copyButton(identity.accountId, "Account ID") : null}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-field-hint">Member since</dt>
                    <dd>
                      {new Intl.DateTimeFormat("en-NG", {
                        month: "long",
                        year: "numeric",
                        timeZone: "Africa/Lagos",
                      }).format(new Date(profile.createdAt))}
                    </dd>
                  </div>
                </dl>
                <Button
                  id={photoButtonId}
                  variant="outline"
                  className="w-full border border-primary-500"
                  disabled={photoUploading}
                  onClick={() => photoInput.current?.click()}
                >
                  {photoUploading ? "Uploading photo…" : "Change profile photo"}
                </Button>
                <span role="status" className="sr-only">
                  {copyMessage}
                </span>
              </section>
              <div className="grid justify-items-start gap-1">
                {identity.onSignOut ? (
                  <Button
                    size="sm"
                    variant="text"
                    data-guide-anchor="sign-out"
                    onClick={() => openAction("logout")}
                  >
                    Sign out
                  </Button>
                ) : null}
                <ReplayGuides />
              </div>
              <div className="grid gap-3 rounded-[24px] border border-border bg-gray-50 p-2">
                <Panel title="Account Details" className={deskPanel}>
                  <div className={`grid gap-3 ${deskBox}`}>
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-field-hint">Account Number</p>
                        {salaryAccount.status === "active" && salaryAccount.accountNumber
                          ? copyButton(salaryAccount.accountNumber, "Account number")
                          : null}
                      </div>
                      <p className="mt-1 text-[clamp(1.4rem,3vw,2.5rem)] font-medium tabular-nums [overflow-wrap:anywhere]">
                        {salaryAccount.status === "active" && salaryAccount.accountNumber
                          ? salaryAccount.accountNumber
                          : "Pending"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-field-hint">Account Name</p>
                      <p className="mt-1 text-sm [overflow-wrap:anywhere]">
                        {salaryAccount.name || "Unavailable"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-field-hint">Bank Name</p>
                      <p className="mt-1 text-sm [overflow-wrap:anywhere]">
                        {salaryAccount.bankName || "Unavailable"}
                      </p>
                    </div>
                  </div>
                </Panel>
                {wallets.data.length ? (
                  <Panel title="Wallets" className={deskPanel}>
                    <ul className="grid gap-2">
                      {wallets.data.map((wallet) => (
                        <li key={wallet.id}>
                          <Link
                            href={`/destinations/wallets/${wallet.id}`}
                            className={`flex min-h-14 flex-wrap items-center gap-2 rounded-[18px] bg-linear-to-b to-surface px-3 py-2 hover:brightness-95 ${wallet.tone === "purple" ? "from-violet-600/15" : wallet.tone === "green" ? "from-success-bg" : wallet.category.toLowerCase() === "emergency" ? "from-danger-bg" : "from-primary-50"}`}
                          >
                            <span
                              className={`grid size-9 shrink-0 place-items-center rounded-lg text-white ${wallet.tone === "purple" ? "bg-violet-600" : wallet.tone === "green" ? "bg-success" : wallet.category.toLowerCase() === "emergency" ? "bg-danger" : "bg-primary-600"}`}
                            >
                              <WalletSymbol category={wallet.category} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium [overflow-wrap:anywhere]">
                                {wallet.name}
                              </span>
                              <span className="block text-xs text-field-hint">{wallet.category}</span>
                            </span>
                            <span className="text-sm font-semibold tabular-nums">
                              {formatMoney(wallet.balance).replace(/\.00$/, "")}
                            </span>
                            <span aria-hidden="true" className="size-2 rotate-45 border-t border-r" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                ) : null}
                <Panel title="Here to help" className={deskPanel}>
                  <div className={deskBox}>
                    <p className="text-sm text-gray-700">
                      Find help with verification, salary splits, and transactions.
                    </p>
                    <Link
                      href="/contact"
                      className="inline-flex min-h-11 items-center text-sm font-medium text-primary-700"
                    >
                      Contact support →
                    </Link>
                  </div>
                </Panel>
              </div>
            </aside>
            <div className="grid content-start gap-4">
              <div className="hidden min-w-0 content-start gap-1 rounded-[24px] border border-border bg-gray-50 p-2 md:grid">
                <Panel
                  title="Personal details"
                  className={deskPanel}
                  actions={
                    tab === "profile" ? null : (
                      <Button size="sm" variant="outline" onClick={() => onTabChange("profile")}>
                        Edit profile
                      </Button>
                    )
                  }
                >
                  <div className={deskBox}>
                    {tab === "profile" ? (
                      <ScreenForm
                        {...form}
                        twoColumns
                        fields={profileFields}
                        label="Save changes"
                        renderField={(field) =>
                          field.name === "username" ? (
                            <div data-guide-anchor="username">
                              <UsernameField error={errors?.username} id={desktopUsernameId} />
                            </div>
                          ) : field.name === "email" || field.name === "phoneNumber" ? (
                            // Saving this form doesn't change these, so they are shown and not editable.
                            <Input
                              label={field.label}
                              value={field.initial ?? ""}
                              placeholder="Not set"
                              readOnly
                            />
                          ) : null
                        }
                      />
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {profileFields
                          .filter(({ name }) => name !== "username")
                          .map(({ name, label, initial }) => (
                            <Input
                              key={name}
                              label={label}
                              value={initial ?? ""}
                              placeholder="Not set"
                              readOnly
                            />
                          ))}
                      </div>
                    )}
                  </div>
                </Panel>
                <Panel
                  title="Salary Income Source"
                  className={deskPanel}
                  actions={
                    tab === "salary" ? null : (
                      <Button size="sm" variant="outline" onClick={() => onTabChange("salary")}>
                        Edit income source
                      </Button>
                    )
                  }
                >
                  <div className={deskBox} data-guide-anchor="salary-settings">
                    {tab === "salary" ? (
                      <ScreenForm {...form} twoColumns fields={salaryFields} label="Save salary details" />
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          className="sm:col-span-2"
                          label="Employer"
                          value={employerName}
                          placeholder="Not set"
                          readOnly
                        />
                        <Input
                          label="Monthly Salary Amount"
                          startAdornment="NGN"
                          value={monthlySalary.amountMinor ? formatMoney(monthlySalary) : ""}
                          placeholder="Not set"
                          readOnly
                          className="[&_input]:pl-16"
                        />
                        <Input
                          label="Expected Payday Day of Month"
                          value={payday ? `${payday}` : ""}
                          placeholder="Not set"
                          readOnly
                        />
                      </div>
                    )}
                  </div>
                </Panel>
                <Panel
                  title="Notifications"
                  className={deskPanel}
                  actions={
                    tab === "notifications" ? null : (
                      <Button size="sm" variant="outline" onClick={() => onTabChange("notifications")}>
                        Notification preferences
                      </Button>
                    )
                  }
                >
                  <div className={deskBox}>
                    <fieldset
                      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-gray-50 p-1"
                      aria-label="Notification channels"
                      data-guide-anchor="notification-channels"
                    >
                      {(
                        [
                          { key: "push", label: "Push Notifications" },
                          { key: "sms", label: "SMS Alerts" },
                          { key: "email", label: "Email Notifications" },
                        ] as const
                      ).map(({ key, label }) => (
                        <Button
                          key={key}
                          size="sm"
                          variant="outline"
                          aria-pressed={noticeGroup === key}
                          className={
                            noticeGroup === key ? "bg-primary-50 text-primary-700" : "text-field-hint"
                          }
                          onClick={() => setNoticeGroup(key)}
                        >
                          {label}
                        </Button>
                      ))}
                    </fieldset>
                    <div className="mt-2 grid">
                      {[
                        {
                          key: noticeGroup,
                          label: {
                            push: "Push notifications",
                            sms: "SMS alerts",
                            email: "Email notifications",
                          }[noticeGroup],
                        },
                        ...(noticeGroup === "push"
                          ? [
                              { key: "salary", label: "Salary and split updates" },
                              { key: "security", label: "Security alerts" },
                            ]
                          : []),
                      ].map(({ key, label }) => (
                        <label
                          key={key}
                          data-guide-anchor="notification-alerts"
                          className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"
                        >
                          {label}
                          <input
                            type="checkbox"
                            role="switch"
                            aria-checked={preferences[key] ?? false}
                            className="peer sr-only"
                            checked={preferences[key] ?? false}
                            onChange={(event) => onPreferenceChange(key, event.currentTarget.checked)}
                          />
                          <span
                            aria-hidden="true"
                            className="grid h-6 w-10 shrink-0 items-center rounded-full bg-gray-150 px-0.5 after:size-5 after:rounded-full after:bg-surface after:content-[''] peer-checked:bg-primary-500 peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-primary-600"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </Panel>
                <Panel
                  title="Security"
                  className={deskPanel}
                  actions={
                    tab === "security" ? null : (
                      <Button size="sm" variant="outline" onClick={() => onTabChange("security")}>
                        Change password
                      </Button>
                    )
                  }
                >
                  <div className={deskBox}>
                    {tab === "security" ? (
                      <div data-guide-anchor="password-settings">
                        <ScreenForm {...form} fields={security} label="Update password" />
                      </div>
                    ) : (
                      <p className="text-sm text-field-hint">Password</p>
                    )}
                    <div className="grid gap-2 border-t border-border pt-3 sm:flex sm:flex-wrap">
                      {(Object.keys(securitySections) as SecuritySection[]).map((section) => (
                        <Button
                          key={section}
                          variant="outline"
                          size="sm"
                          className={securityOutline}
                          data-guide-anchor={section}
                          onClick={() => setSecuritySection(section)}
                        >
                          <ProfileMenuIcon name={securitySections[section].icon} />
                          {securitySections[section].label}
                        </Button>
                      ))}
                      {onPaymentPin ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className={securityOutline}
                          data-guide-anchor="payment-pin"
                          onClick={onPaymentPin}
                        >
                          <ProfileMenuIcon name="security" />
                          Payment PIN
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Panel>
                <Panel
                  title="Device Management"
                  className={deskPanel}
                  actions={
                    tab !== "devices" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        data-guide-anchor="manage-devices"
                        onClick={() => onTabChange("devices")}
                      >
                        View devices
                      </Button>
                    ) : otherDevices.length ? (
                      <Button size="sm" variant="outline" onClick={() => openAction("logout-others")}>
                        Log out other devices
                      </Button>
                    ) : null
                  }
                >
                  {tab === "devices" ? (
                    <ul
                      data-guide-anchor={devices.data.length ? "device-list" : undefined}
                      className="divide-y divide-border"
                    >
                      {devices.data.map((device) => (
                        <li
                          key={device.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3"
                        >
                          <div>
                            <p className="font-medium">
                              {device.name}{" "}
                              {device.current ? <StatusBadge tone="info">Current device</StatusBadge> : null}
                            </p>
                            <p className="text-sm text-field-hint">
                              {device.location} · {formatDate(device.createdAt)}
                            </p>
                          </div>
                          {!device.current ? (
                            <Button variant="outline" onClick={() => openAction(device)}>
                              Revoke access
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </Panel>
              </div>
              <div key={tab} className="paysplit-swap min-w-0 md:hidden">
                {mobileView === "username" && !usernameEditing ? (
                  <UsernameSummary
                    onChange={() => {
                      flushSync(() => setUsernameEditing(true));
                      document.getElementById(mobileUsernameId)?.focus();
                    }}
                  />
                ) : null}
                {mobileView === "username" && usernameEditing ? (
                  <div className="paysplit-mobile-profile-form">
                    <ScreenForm
                      {...form}
                      fields={[{ name: "username", label: "Username" }]}
                      renderField={() => <UsernameField error={errors?.username} id={mobileUsernameId} />}
                      label="Save username"
                      onSubmit={({ username }) => {
                        if (typeof username !== "string" || !username.trim()) return;
                        onSubmit({ username, firstName, lastName });
                      }}
                    />
                  </div>
                ) : null}
                {tab === "profile" && mobileView === "details" && (
                  <MobileProfileDetails
                    {...form}
                    profile={profile}
                    avatarUrl={member.avatarUrl}
                    tier={tier}
                    photoUploading={photoUploading}
                    onChoosePhoto={() => photoInput.current?.click()}
                    onSalary={() => selectMobile("salary")}
                  />
                )}
                {tab === "security" && (
                  <div
                    className="paysplit-mobile-profile-form md:hidden"
                    data-guide-anchor="password-settings"
                  >
                    <ScreenForm
                      {...form}
                      fields={security.slice(0, 2)}
                      label="Change Password"
                      onSubmit={(values) =>
                        onSubmit({ ...values, confirmPassword: values.newPassword ?? "" })
                      }
                    />
                    {onPaymentPin ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className={securityOutline}
                        data-guide-anchor="payment-pin"
                        onClick={onPaymentPin}
                      >
                        <ProfileMenuIcon name="security" />
                        Payment PIN
                      </Button>
                    ) : null}
                  </div>
                )}
                {tab === "notifications" && (
                  <MobileNotificationPreferences preferences={preferences} onChange={onPreferenceChange} />
                )}
                {tab === "devices" && (
                  <MobileDevices
                    devices={devices.data}
                    onRemove={openAction}
                    onLogoutOthers={otherDevices.length ? () => openAction("logout-others") : undefined}
                  />
                )}
                {tab === "salary" ? (
                  <div data-guide-anchor="salary-settings">
                    <ScreenForm {...form} fields={salaryFields} label="Save salary details" />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <Modal
            open={openAccount}
            onClose={() => onAccountChange(false)}
            title="Account Details"
            className="paysplit-profile-account-dialog"
            mobilePage
            mobileToolbar
          >
            <MobileAccountDetails account={salaryAccount} />
            <div className="hidden md:block">
              <Details
                items={[
                  {
                    label: "Account Number",
                    value: salaryAccount.status === "pending" ? "Pending" : salaryAccount.accountNumber,
                  },
                  { label: "Account Name", value: salaryAccount.name },
                  { label: "Bank Name", value: salaryAccount.bankName },
                  { label: "Expected Salary", value: formatMoney(monthlySalary) },
                ]}
              />
            </div>
          </Modal>
          <Modal
            open={securitySection !== null}
            onClose={() => setSecuritySection(null)}
            title={securitySection ? securitySections[securitySection].label : "Security"}
            mobilePage
            mobileToolbar
            width={500}
          >
            {securitySection === "two-factor" && securitySettings?.twoFactor ? (
              <TwoFactorScreen {...securitySettings.twoFactor} />
            ) : securitySection === "biometrics" && securitySettings?.biometrics ? (
              <BiometricsScreen {...securitySettings.biometrics} />
            ) : securitySection ? (
              <p className="text-sm text-field-hint">Coming soon.</p>
            ) : null}
          </Modal>
          <Modal
            open={action !== null}
            onClose={() => !actionBusy && setAction(null)}
            title={actionTitle}
            actions={
              action === "delete" ? (
                <Link href="/contact" className="inline-flex min-h-12 items-center text-primary-700">
                  Request account closure
                </Link>
              ) : (
                <Button
                  disabled={actionBusy || (action === "logout" && !identity.onSignOut)}
                  onClick={() => void confirmAction()}
                >
                  {actionBusy ? "Please wait…" : "Confirm"}
                </Button>
              )
            }
          >
            <p className="text-sm text-field-hint">
              {action === "delete"
                ? "Request account closure so PaySplit can review your account and any remaining funds."
                : action === "logout-others"
                  ? "This signs out every other device. You stay signed in on this one."
                  : typeof action === "object" && action
                    ? `Sign out ${action.name}?`
                    : "Sign out of PaySplit on this device?"}
            </p>
            {actionError ? (
              <p role="alert" className="mt-2 text-sm text-danger">
                {actionError}
              </p>
            ) : null}
          </Modal>
        </ScreenContent>
      </WebFrame>
    </div>
  );
}
