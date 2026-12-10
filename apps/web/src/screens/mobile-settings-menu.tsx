import { Avatar } from "@paysplit/ui";
import { useState } from "react";
import { useProfileIdentity } from "./profile-identity";
import type { Profile, SettingsTab } from "./settings";
import { focus } from "./shared";

export function ProfileMenuIcon({ name, danger = false }: { name: string; danger?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`size-6 shrink-0 ${danger ? "bg-danger" : "bg-charcoal"}`}
      style={{ mask: `url("/app-design/profile-${name}.svg") center / contain no-repeat` }}
    />
  );
}

function ProfileMenuRows({
  rows,
  danger = false,
}: {
  rows: readonly { label: string; icon: string; action: () => void }[];
  danger?: boolean;
}) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-surface">
      {rows.map(({ label, icon, action }) => (
        <li key={label}>
          <button
            type="button"
            onClick={action}
            className={`flex min-h-[clamp(3rem,6.6dvh,4.25rem)] w-full items-center gap-3 px-3 py-2 text-left text-[15px] font-medium hover:bg-gray-50 ${danger ? "text-danger" : "text-charcoal"} ${focus}`}
          >
            <ProfileMenuIcon name={icon} danger={danger} />
            {label}
            {danger ? null : (
              <span
                aria-hidden="true"
                className="ml-auto size-[18px] shrink-0 bg-field-hint"
                style={{
                  mask: 'url("/foundations/chevron.svg") center / contain no-repeat',
                  rotate: "-90deg",
                }}
              />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function MobileSettingsMenu({
  profile,
  avatarUrl,
  onSelect,
  onAccountDetails,
  onLogout,
  onDelete,
  onSecurity,
}: {
  profile: Profile;
  avatarUrl: string | null;
  onSelect: (tab: SettingsTab) => void;
  onAccountDetails: () => void;
  onLogout: () => void;
  onDelete: () => void;
  onSecurity: (feature: "2 Factor Authentication" | "Biometrics") => void;
}) {
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const { accountId, username } = useProfileIdentity();
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-[clamp(1rem,2.4dvh,1.75rem)] md:hidden">
      <div className="grid rounded-[20px] border border-border bg-surface px-3 py-1.5">
        <button
          type="button"
          aria-label="Profile Details"
          onClick={() => onSelect("profile")}
          className={`flex min-h-14 items-center gap-3 rounded-sm text-left ${focus}`}
        >
          <Avatar src={avatarUrl} name={name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold [overflow-wrap:anywhere]">
              {name || "Your profile"}
            </span>
            <span className="block text-sm text-field-hint [overflow-wrap:anywhere]">
              {username ? `@${username}` : "Set your username"}
            </span>
          </span>
          <ProfileMenuIcon name="details" />
        </button>
        <div className="flex min-h-12 items-center gap-2 border-t border-border text-xs">
          <span className="shrink-0 text-field-hint">Account ID</span>
          <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
            {accountId || "Unavailable"}
          </span>
          {accountId ? (
            <button
              type="button"
              aria-label="Copy account ID"
              onClick={() =>
                void navigator.clipboard
                  ?.writeText(accountId)
                  .then(() => setCopied(true))
                  .catch(() => undefined)
              }
              className={`grid size-12 shrink-0 place-items-center rounded-sm hover:bg-gray-50 ${focus}`}
            >
              <ProfileMenuIcon name="copy" />
            </button>
          ) : null}
          <span className="sr-only" role="status">
            {copied ? "Account ID copied" : null}
          </span>
        </div>
      </div>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Main</h2>
        <ProfileMenuRows
          rows={[
            { label: "Account Details", icon: "account", action: onAccountDetails },
            {
              label: "Notification Preference",
              icon: "notifications",
              action: () => onSelect("notifications"),
            },
          ]}
        />
      </section>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Security</h2>
        <ProfileMenuRows
          rows={[
            { label: "Change Password", icon: "security", action: () => onSelect("security") },
            {
              label: "2 Factor Authentication",
              icon: "mfa",
              action: () => onSecurity("2 Factor Authentication"),
            },
            { label: "Device Management", icon: "devices", action: () => onSelect("devices") },
            { label: "Biometrics", icon: "biometrics", action: () => onSecurity("Biometrics") },
          ]}
        />
      </section>
      <section>
        <h2 className="mb-2 text-sm font-semibold">Actions</h2>
        <ProfileMenuRows
          danger
          rows={[
            { label: "Logout", icon: "logout", action: onLogout },
            { label: "Delete Account", icon: "delete", action: onDelete },
          ]}
        />
      </section>
    </div>
  );
}
