import { Avatar, Button, StatusBadge } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import type { Profile, SettingsTab } from "./settings";
import { focus } from "./shared";

const sections = [
  {
    title: "Main",
    items: [
      { label: "Profile Details", tab: "profile", icon: "details" },
      { label: "Salary income source", tab: "salary", icon: "account" },
      { label: "Notification Preference", tab: "notifications", icon: "notifications" },
    ],
  },
  {
    title: "Security",
    items: [
      { label: "Change Password", tab: "security", icon: "security" },
      { label: "Device Management", tab: "devices", icon: "devices" },
    ],
  },
] satisfies readonly { title: string; items: readonly { label: string; tab: SettingsTab; icon: string }[] }[];

export function MobileSettingsMenu({
  profile,
  avatarUrl,
  tier,
  photoUploading,
  onChoosePhoto,
  onSelect,
  onAccountDetails,
}: {
  profile: Profile;
  avatarUrl: string | null;
  tier: string;
  photoUploading: boolean;
  onChoosePhoto: () => void;
  onSelect: (tab: SettingsTab) => void;
  onAccountDetails: () => void;
}) {
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  return (
    <div className="grid gap-4 md:hidden">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
        <Avatar src={avatarUrl} name={name} size={48} />
        <div className="min-w-0">
          <p className="break-words font-semibold">{name || "Your profile"}</p>
          <p className="text-sm text-field-hint [overflow-wrap:anywhere]">{profile.email}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3">
            <StatusBadge tone="info">{tier}</StatusBadge>
            <Button
              type="button"
              size="sm"
              variant="text"
              className="min-h-11"
              disabled={photoUploading}
              onClick={onChoosePhoto}
            >
              {photoUploading ? "Uploading photo..." : avatarUrl ? "Change photo" : "Add photo"}
            </Button>
          </div>
        </div>
      </div>
      {sections.map(({ title, items }) => (
        <section key={title}>
          <h2 className="mb-2 text-sm font-semibold text-gray-700">{title}</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {title === "Main" ? (
              <li>
                <button
                  type="button"
                  onClick={onAccountDetails}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-sm px-4 text-left text-sm font-medium ${focus}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Image
                      src="/app-design/profile-account.svg"
                      width={24}
                      height={24}
                      alt=""
                      className="shrink-0"
                      unoptimized
                    />
                    Account Details
                  </span>
                  <Image
                    src="/foundations/chevron.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="-rotate-90"
                    unoptimized
                  />
                </button>
              </li>
            ) : null}
            {items.map(({ label, tab, icon }) => (
              <li key={tab}>
                <button
                  type="button"
                  onClick={() => onSelect(tab)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-sm px-4 text-left text-sm font-medium ${focus}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Image
                      src={`/app-design/profile-${icon}.svg`}
                      width={24}
                      height={24}
                      alt=""
                      className="shrink-0"
                      unoptimized
                    />
                    {label}
                  </span>
                  <Image
                    src="/foundations/chevron.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="-rotate-90"
                    unoptimized
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-700">Actions</h2>
        <div className="grid divide-y divide-border rounded-2xl border border-border bg-surface px-4">
          <Link
            className={`inline-flex min-h-12 items-center text-sm text-primary-700 ${focus}`}
            href="/contact"
          >
            Contact support
          </Link>
        </div>
      </section>
    </div>
  );
}
