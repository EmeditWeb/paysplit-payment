"use client";

import { Avatar, Button, Checkbox, type CursorPage, formatMoney, Modal, StatusBadge } from "@paysplit/ui";
import Link from "next/link";
import { useRef, useState } from "react";
import { WalletCards } from "./destinations";
import type { Account, Wallet } from "./fixtures";
import { MobileSettingsMenu } from "./mobile-settings-menu";
import { PaySplitCardArtwork } from "./paysplit-card-art";
import {
  Details,
  type Field,
  type FormContract,
  formatDate,
  Panel,
  ScreenContent,
  ScreenForm,
  type ScreenState,
  Tabs,
  useMember,
  WebFrame,
} from "./shared";
import { ThemeToggle } from "./theme-toggle";

const tabs = [
  { key: "profile", label: "Personal details" },
  { key: "security", label: "Security" },
  { key: "notifications", label: "Notifications" },
  { key: "devices", label: "Devices" },
  { key: "salary", label: "Salary income source" },
] as const;
export type SettingsTab = (typeof tabs)[number]["key"];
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
    onTabChange: (tab: SettingsTab) => void;
    onRevoke: (id: string) => void;
    onPreferenceChange: (key: string, checked: boolean) => void;
    preferences: Record<string, boolean>;
    openAccount: boolean;
    onAccountChange: (open: boolean) => void;
    /** Verification tier label, worked out from the member's KYC stage. */
    tier: string;
    onPhotoChange: (file: File) => void;
    photoUploading: boolean;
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
  ...state
}: SettingsProps) {
  const member = useMember();
  const photoInput = useRef<HTMLInputElement>(null);
  const [mobileDetails, setMobileDetails] = useState(tab !== "profile");
  const { firstName, lastName, email, phoneNumber, employerName, payday, monthlySalary } = profile;
  const profileFields: Field[] = [
    { name: "firstName", label: "First name", initial: firstName, autoComplete: "given-name" },
    { name: "lastName", label: "Last name", initial: lastName, autoComplete: "family-name" },
    { name: "email", label: "Email address", initial: email, type: "email", autoComplete: "email" },
    { name: "phoneNumber", label: "Phone Number", initial: phoneNumber, type: "tel", autoComplete: "tel" },
  ];
  const salaryFields: Field[] = [
    { name: "employerName", label: "Employer", initial: employerName },
    {
      name: "payday",
      label: "Expected Payday Day of Month",
      initial: payday ? String(payday) : "",
      format: "integer",
    },
    {
      name: "monthlySalary",
      label: "Monthly Salary Amount (₦)",
      initial: (monthlySalary.amountMinor / 100).toFixed(2),
      format: "money",
    },
  ];
  const form = { onSubmit, submitting, ...(errors ? { errors } : {}) };
  return (
    <WebFrame
      title="Profile & Settings"
      hero={<PaySplitCardArtwork placement="dashboard" cardholderName={firstName || member.name} />}
      mobile={{
        title: mobileDetails ? mobileTitles[tab] : "Profile",
        ...(mobileDetails ? { back: () => setMobileDetails(false) } : {}),
        hideNavigation: true,
        actions: mobileDetails ? null : <ThemeToggle />,
      }}
    >
      <ScreenContent {...state}>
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

        {!mobileDetails ? (
          <MobileSettingsMenu
            profile={profile}
            avatarUrl={member.avatarUrl}
            tier={tier}
            photoUploading={photoUploading}
            onChoosePhoto={() => photoInput.current?.click()}
            onAccountDetails={() => onAccountChange(true)}
            onSelect={(next) => {
              onTabChange(next);
              setMobileDetails(true);
            }}
          />
        ) : null}
        <div
          className={`${mobileDetails ? "grid" : "hidden md:grid"} gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]`}
        >
          <div className="hidden content-start gap-4 md:grid">
            <Panel title="Profile">
              <div className="flex flex-wrap items-center gap-4">
                <Avatar src={member.avatarUrl} name={`${firstName} ${lastName}`} size={72} />
                <div>
                  <p className="text-xl font-semibold">
                    {firstName} {lastName}
                  </p>
                  <StatusBadge tone="info">{tier}</StatusBadge>
                  <div>
                    <Button
                      variant="text"
                      size="sm"
                      className="min-h-11"
                      disabled={photoUploading}
                      onClick={() => photoInput.current?.click()}
                    >
                      {photoUploading
                        ? "Uploading photo..."
                        : member.avatarUrl
                          ? "Change photo"
                          : "Add photo"}
                    </Button>
                  </div>
                </div>
              </div>
              <Details items={[{ label: "Member since", value: formatDate(profile.createdAt) }]} />
              <Button variant="outline" onClick={() => onAccountChange(true)}>
                Account Details
              </Button>
            </Panel>
            <Panel title="Here to help">
              <p className="text-sm text-gray-700">
                Find help with verification, salary splits, and transactions.
              </p>
              <Link
                href="/contact"
                className="inline-flex min-h-11 items-center text-sm font-medium text-primary-700"
              >
                Contact support →
              </Link>
            </Panel>
          </div>
          <div className="grid content-start gap-4">
            <div className="hidden md:block">
              <Tabs items={tabs} value={tab} onChange={onTabChange} label="Settings sections" />
            </div>
            <div key={tab} className="paysplit-swap min-w-0">
              <Panel
                title={tabs.find((item) => item.key === tab)?.label ?? "Settings"}
                className="max-md:border-transparent max-md:bg-transparent max-md:p-0"
              >
                {tab === "profile" ? (
                  <ScreenForm {...form} fields={profileFields} label="Save changes" />
                ) : null}
                {tab === "salary" ? (
                  <ScreenForm {...form} fields={salaryFields} label="Save salary details" />
                ) : null}
                {tab === "security" ? (
                  <ScreenForm {...form} fields={security} label="Update password" />
                ) : null}
                {tab === "notifications" ? (
                  <div className="grid gap-2">
                    {[
                      { key: "salary", label: "Salary and split updates" },
                      { key: "security", label: "Security alerts" },
                      { key: "email", label: "Email notifications" },
                    ].map(({ key, label }) => (
                      <Checkbox
                        key={key}
                        label={label}
                        checked={preferences[key] ?? false}
                        onChange={(event) => onPreferenceChange(key, event.currentTarget.checked)}
                      />
                    ))}
                  </div>
                ) : null}
                {tab === "devices" ? (
                  <ul className="divide-y divide-border">
                    {devices.data.map((device) => (
                      <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <div>
                          <p className="font-medium">
                            {device.name}{" "}
                            {device.current ? <StatusBadge tone="info">Current device</StatusBadge> : null}
                          </p>
                          <p className="text-sm text-gray-700">
                            {device.location} · {formatDate(device.createdAt)}
                          </p>
                        </div>
                        {!device.current ? (
                          <Button variant="outline" onClick={() => onRevoke(device.id)}>
                            Revoke access
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Panel>
            </div>
          </div>
        </div>
        {wallets.data.length ? (
          <div className="mt-4 hidden md:block">
            <Panel title="Wallets">
              <WalletCards wallets={wallets.data} />
            </Panel>
          </div>
        ) : null}
        <Modal
          open={openAccount}
          onClose={() => onAccountChange(false)}
          title="Account Details"
          mobilePage
          mobileToolbar
        >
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
        </Modal>
      </ScreenContent>
    </WebFrame>
  );
}
