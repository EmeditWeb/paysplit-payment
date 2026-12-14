import { Avatar, Button, formatMoney, Input, StatusBadge } from "@paysplit/ui";
import Link from "next/link";
import type { Account } from "./fixtures";
import { ProfileMenuIcon } from "./mobile-settings-menu";
import { useProfileIdentity } from "./profile-identity";
import { ProfilePhotoButton } from "./profile-photo-button";
import type { Device, Profile } from "./settings";
import { type Field, type FormContract, focus, formatDate, ScreenForm } from "./shared";
import { UsernameField } from "./username-field";

export function MobileProfileDetails({
  profile,
  avatarUrl,
  tier,
  photoUploading,
  onChoosePhoto,
  onSalary,
  ...form
}: FormContract & {
  profile: Profile;
  avatarUrl: string | null;
  tier: string;
  photoUploading: boolean;
  onChoosePhoto: () => void;
  onSalary: () => void;
}) {
  const { firstName, lastName, email, phoneNumber, employerName, monthlySalary, payday } = profile;
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const { accountId, canSetMobileNumber } = useProfileIdentity();
  const field: Field = { name: "fullName", label: "Full Name", initial: fullName, autoComplete: "name" };
  return (
    <div className="paysplit-mobile-profile-form grid gap-4 md:hidden">
      <div className="grid justify-items-center">
        <Avatar src={avatarUrl} name={fullName} size={100} />
        <div className="flex items-center gap-3">
          <StatusBadge tone="info">{tier}</StatusBadge>
          <ProfilePhotoButton
            uploading={photoUploading}
            hasPhoto={Boolean(avatarUrl)}
            onClick={onChoosePhoto}
          />
        </div>
      </div>
      <ScreenForm
        fields={[field, { name: "username", label: "Username" }]}
        renderField={({ name }) =>
          name === "username" ? <UsernameField error={form.errors?.username} /> : null
        }
        {...form}
        label="Save changes"
        onSubmit={(values) => {
          const name = String(values.fullName ?? "").trim();
          const separator = name.indexOf(" ");
          const username = values.username ?? "";
          if (name === fullName) form.onSubmit({ username, firstName, lastName });
          else if (lastName && name.endsWith(` ${lastName}`))
            form.onSubmit({ username, firstName: name.slice(0, -lastName.length).trim(), lastName });
          else if (firstName && name.startsWith(`${firstName} `))
            form.onSubmit({ username, firstName, lastName: name.slice(firstName.length).trim() });
          else
            form.onSubmit({
              username,
              firstName: separator < 0 ? name : name.slice(0, separator),
              lastName: separator < 0 ? "" : name.slice(separator + 1).trim(),
            });
        }}
      >
        <Input label="Account ID" value={accountId ?? ""} placeholder="Unavailable" readOnly />
        <Input label="Email address" value={email} placeholder="Not set" readOnly />
        <Input label="Mobile phone number" value={phoneNumber} placeholder="Not set" readOnly />
        {canSetMobileNumber && !phoneNumber ? (
          <Link
            href="/kyc"
            className={`flex min-h-11 w-fit items-center rounded-sm text-sm text-primary-700 ${focus}`}
          >
            Set mobile number
          </Link>
        ) : null}
        <Input label="Employer" value={employerName} placeholder="Not set" readOnly />
        <Input
          label="Monthly Salary Amount"
          value={monthlySalary.amountMinor ? formatMoney(monthlySalary) : ""}
          placeholder="Not set"
          readOnly
        />
        <Input label="Expected Payday" value={payday ?? ""} placeholder="Not set" readOnly />
      </ScreenForm>
      <Button variant="outline" onClick={onSalary}>
        {employerName ? "Change salary income source" : "Set salary income source"}
      </Button>
    </div>
  );
}

export function MobileAccountDetails({ account }: { account: Account }) {
  return (
    <dl className="overflow-hidden rounded-[20px] border border-border bg-surface md:hidden">
      <div className="bg-linear-to-br from-primary-50 to-surface px-3 py-3">
        <dt className="text-sm">Account Number</dt>
        <dd className="mt-1 text-[clamp(1.5rem,8vw,2.25rem)] font-semibold tabular-nums [overflow-wrap:anywhere]">
          {account.status === "active" && account.accountNumber ? account.accountNumber : "Pending"}
        </dd>
      </div>
      <div className="grid gap-3 px-4 py-3">
        <div>
          <dt className="text-xs text-field-hint">Account Name</dt>
          <dd className="text-sm [overflow-wrap:anywhere]">{account.name || "Unavailable"}</dd>
        </div>
        <div>
          <dt className="text-xs text-field-hint">Bank Name</dt>
          <dd className="text-sm [overflow-wrap:anywhere]">{account.bankName || "Unavailable"}</dd>
        </div>
      </div>
    </dl>
  );
}

export function MobileNotificationPreferences({
  preferences,
  onChange,
}: {
  preferences: Record<string, boolean>;
  onChange: (key: string, checked: boolean) => void;
}) {
  return (
    <div className="grid gap-3 md:hidden" data-guide-anchor="notification-alerts">
      {[
        { key: "push", label: "Push Notification" },
        { key: "sms", label: "SMS Notification" },
        { key: "email", label: "Email Notification" },
      ].map(({ key, label }) => (
        <label
          key={key}
          className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 text-sm"
        >
          {label}
          <span className="relative grid h-11 w-12 shrink-0 place-items-center">
            <input
              type="checkbox"
              role="switch"
              aria-checked={preferences[key] ?? false}
              checked={preferences[key] ?? false}
              onChange={(event) => onChange(key, event.currentTarget.checked)}
              className={`peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-sm ${focus}`}
            />
            <span
              aria-hidden="true"
              className="h-5 w-[38px] rounded-full bg-gray-300 p-0.5 peer-checked:bg-primary-600 peer-checked:[&>span]:translate-x-[18px]"
            >
              <span className="block size-4 rounded-full bg-white motion-safe:transition-transform" />
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function MobileDevices({
  devices,
  onRemove,
  onLogoutOthers,
}: {
  devices: readonly Device[];
  onRemove: (device: Device) => void;
  /** Left out when this is the only device. */
  onLogoutOthers: (() => void) | undefined;
}) {
  const ordered = [...devices].sort((a, b) => Number(b.current) - Number(a.current));
  return (
    <div className="grid gap-4 md:hidden" data-guide-anchor="device-list">
      {ordered.length ? (
        <ol className="grid list-none gap-3">
          {ordered.map((device, index) => (
            <li
              key={device.id}
              className="grid gap-1 rounded-[20px] border border-border bg-surface px-3 py-3"
            >
              <div className="flex min-h-9 items-start justify-between gap-2">
                <span className="inline-grid size-7 place-items-center rounded-full bg-primary-500 text-xs font-medium text-on-primary">
                  {index + 1}
                </span>
                {device.current ? (
                  <StatusBadge tone="info">Active Device</StatusBadge>
                ) : (
                  <button
                    type="button"
                    aria-label={`Remove ${device.name}`}
                    onClick={() => onRemove(device)}
                    className={`grid size-12 place-items-center rounded-sm hover:bg-danger-bg ${focus}`}
                  >
                    <ProfileMenuIcon name="delete" danger />
                  </button>
                )}
              </div>
              <p className="font-semibold [overflow-wrap:anywhere]">{device.name}</p>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-field-hint">
                <span>{device.location}</span>
                <time className="text-xs" dateTime={device.createdAt}>
                  Last seen {formatDate(device.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-field-hint">No active devices to display.</p>
      )}
      {onLogoutOthers ? (
        <button
          type="button"
          onClick={onLogoutOthers}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border border-danger bg-surface px-3 text-sm font-medium text-danger ${focus}`}
        >
          <ProfileMenuIcon name="delete" danger /> Log Out Other Devices
        </button>
      ) : null}
    </div>
  );
}
