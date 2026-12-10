"use client";

import Image from "next/image";
import Link from "next/link";
import { Brand } from "./brand";

const links = [
  { key: "dashboard", href: "/dashboard", text: "Dashboard", mobile: "Home", icon: "home" },
  { key: "transactions", href: "/transactions", text: "Transactions", mobile: "History", icon: "history" },
  {
    key: "destinations",
    href: "/destinations",
    text: "Destinations",
    mobile: "Destination",
    icon: "destination",
  },
  {
    key: "splitRules",
    href: "/split-rules",
    text: "Split Rules",
    mobile: "Split Rules",
    icon: "split-rules",
  },
] as const;

const dateLabel = new Intl.DateTimeFormat("en-NG", {
  weekday: "long",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

export type NavigationSection = (typeof links)[number]["key"];
export type TopNavigationProps = {
  active: NavigationSection;
  profile: { name: string; avatarSrc?: string; mobileAvatarSrc?: string };
  createdAt?: string;
  onSearch?: () => void;
  onNotifications?: () => void;
  onProfile: () => void;
};

const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
const utilityClass = `grid size-11 shrink-0 place-items-center rounded-sm border border-border hover:bg-gray-50 ${focusClass}`;

function Avatar({ src, name, size }: { src?: string | undefined; name: string; size: 23 | 40 }) {
  return src ? (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="aspect-square shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-full bg-primary-100 text-xs font-semibold text-primary-850"
    >
      {Array.from(name.trim())[0]?.toUpperCase() || "?"}
    </span>
  );
}

export function TopNavigation({
  active,
  profile,
  createdAt,
  onSearch,
  onNotifications,
  onProfile,
}: TopNavigationProps) {
  return (
    <>
      <header className="hidden min-h-[63px] grid-cols-[minmax(0,1fr)_auto_minmax(148px,1fr)] items-center border-b border-border bg-surface px-4 md:grid xl:px-9">
        <Link
          href="/dashboard"
          className={`inline-flex min-h-11 w-fit items-center rounded-sm ${focusClass}`}
          aria-label="PaySplit home"
        >
          <Brand />
        </Link>
        <nav aria-label="Main navigation" className="flex min-w-0 self-stretch">
          {links.map(({ key, href, text }) => (
            <Link
              key={key}
              href={href}
              aria-current={active === key ? "page" : undefined}
              className={`flex min-h-11 items-center border-b-2 px-2 text-sm whitespace-nowrap xl:px-3 hover:bg-gray-50 ${focusClass} ${active === key ? "border-primary-500 font-semibold" : "border-transparent"}`}
            >
              {text}
            </Link>
          ))}
        </nav>
        <div className="flex min-w-0 items-center justify-end gap-2 xl:gap-3">
          {onSearch ? (
            <button type="button" onClick={onSearch} aria-label="Search" className={utilityClass}>
              <Image src="/foundations/search.svg" alt="" width={20} height={20} unoptimized />
            </button>
          ) : null}
          {onNotifications ? (
            <button
              type="button"
              onClick={onNotifications}
              aria-label="Notifications"
              className={utilityClass}
            >
              <Image src="/foundations/bell.svg" alt="" width={20} height={20} unoptimized />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onProfile}
            aria-label={`Profile for ${profile.name}`}
            className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-sm border border-border px-3 text-sm hover:bg-gray-50 ${focusClass}`}
          >
            <Avatar src={profile.avatarSrc} name={profile.name} size={23} />
            <span className="hidden max-w-24 truncate xl:inline">{profile.name}</span>
          </button>
        </div>
      </header>
      <header className="flex items-center justify-between gap-3 bg-primary-850 px-4 py-3 text-white md:hidden">
        <button
          type="button"
          onClick={onProfile}
          className={`flex min-h-11 min-w-0 items-center gap-2 rounded-sm text-left ${focusClass}`}
          aria-label={`Profile for ${profile.name}`}
        >
          <Avatar src={profile.mobileAvatarSrc ?? profile.avatarSrc} name={profile.name} size={40} />
          <span className="min-w-0 break-words">
            <span className="block font-bold">Hello, {profile.name}!</span>
            {createdAt ? (
              <time className="block text-xs" dateTime={createdAt}>
                {dateLabel.format(new Date(createdAt))}
              </time>
            ) : null}
          </span>
        </button>
        {onNotifications ? (
          <button
            type="button"
            onClick={onNotifications}
            aria-label="Notifications"
            className={`grid size-11 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 ${focusClass}`}
          >
            <Image src="/foundations/mobile-bell.svg" alt="" width={24} height={24} unoptimized />
          </button>
        ) : null}
      </header>
    </>
  );
}

export function MobileNavigation({ active, fixed = true }: { active?: NavigationSection; fixed?: boolean }) {
  return (
    <nav
      aria-label="Main navigation"
      className={`mx-auto grid max-w-[358px] grid-cols-4 gap-0.5 rounded-[28px] border border-border bg-gray-50 p-1.5 shadow-sm ${fixed ? "fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 w-[calc(100%-2rem)] md:hidden" : "w-[calc(100%-1rem)]"}`}
    >
      {links.map(({ key, href, mobile, icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={active === key ? "page" : undefined}
          className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-[22px] px-0.5 text-center text-[11px] leading-3.5 ${focusClass} ${active === key ? "bg-surface font-semibold text-primary-700" : "text-gray-700 hover:bg-surface"}`}
        >
          <Image
            src={`/foundations/${icon}${active === key ? "-active" : ""}.svg`}
            alt=""
            width={20}
            height={20}
            unoptimized
          />
          {mobile}
        </Link>
      ))}
    </nav>
  );
}
