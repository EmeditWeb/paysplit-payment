"use client";

import { Avatar, MobileNavigation } from "@paysplit/ui";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { NotificationBell } from "./notification-bell";
import { PaySplitCardArtwork } from "./paysplit-card-art";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
const iconTarget = `grid size-11 shrink-0 place-items-center rounded-full ${focus}`;
const sections = {
  "/dashboard": "dashboard",
  "/transactions": "transactions",
  "/destinations": "destinations",
  "/split-rules": "splitRules",
} as const;
export type MobileFrameOptions = {
  title?: string;
  back?: string | (() => void);
  hideNavigation?: boolean;
  actions?: ReactNode;
  home?: { name: string; date: string };
  toolbar?: ReactNode;
  leadingAction?: ReactNode;
};

export function MobileBack({ back }: { back: string | (() => void) }) {
  const arrow = <Image src="/app-design/back.svg" width={44} height={44} alt="" unoptimized />;
  return typeof back === "string" ? (
    <Link href={back} aria-label="Back" className={iconTarget}>
      {arrow}
    </Link>
  ) : (
    <button type="button" onClick={back} aria-label="Back" className={iconTarget}>
      {arrow}
    </button>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function MobileAppHeader({
  title,
  mobile,
  actions,
  onProfile,
  onNotifications,
  unread = 0,
  member,
}: {
  title: string;
  mobile?: MobileFrameOptions | undefined;
  actions?: ReactNode;
  onProfile?: (() => void) | undefined;
  onNotifications?: (() => void) | undefined;
  unread?: number | undefined;
  member: { name: string; avatarUrl: string | null };
}) {
  const home = mobile?.home;
  if (home) {
    const profile = (
      <>
        <Avatar src={member.avatarUrl} name={home.name} size={44} />
        <span className="min-w-0">
          <span className="break-words text-base leading-tight font-semibold block">Hello, {home.name}!</span>
          <time dateTime={home.date} className="mt-1 block text-xs leading-tight">
            {dateFormat.format(new Date(home.date))}
          </time>
        </span>
      </>
    );
    const profileStyle = `flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm text-left ${focus}`;
    return (
      <header className="paysplit-mobile-home relative isolate min-h-56 overflow-hidden px-4 pt-3 text-white md:hidden">
        <PaySplitCardArtwork placement="dashboard" cardholderName={home.name} />
        <div className="relative flex items-start justify-between gap-3">
          <h1 className="sr-only">Home</h1>
          {onProfile ? (
            <button
              type="button"
              data-guide-anchor="mobile-profile"
              onClick={onProfile}
              className={profileStyle}
              aria-label={`Profile for ${home.name}`}
            >
              {profile}
            </button>
          ) : (
            <Link href="/settings" aria-label={`Profile for ${home.name}`} className={profileStyle}>
              {profile}
            </Link>
          )}
          {onNotifications ? (
            <NotificationBell
              unread={unread}
              icon="/foundations/mobile-bell.svg"
              size={24}
              className={`${iconTarget} border border-white/20 bg-white/10`}
              onClick={onNotifications}
            />
          ) : null}
        </div>
      </header>
    );
  }

  if (mobile?.toolbar) {
    return (
      <header className="border-b border-border bg-surface px-4 py-1.5 md:hidden">
        <h1 className="sr-only">{mobile.title ?? title}</h1>
        {mobile.toolbar}
      </header>
    );
  }

  const tools = mobile?.actions === undefined ? actions : mobile.actions;
  const back = mobile?.back;
  const headerTools = mobile?.hideNavigation;
  const heading = mobile?.title ?? title;
  if (back) {
    return (
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-border bg-surface px-4 py-1.5 md:hidden">
        <div className="flex min-w-0 flex-[1_1_9rem] items-center gap-2">
          <MobileBack back={back} />
          <h1 className="min-w-0 text-lg leading-tight font-semibold [overflow-wrap:anywhere]">{heading}</h1>
        </div>
        {tools ? <div className="ml-auto flex max-w-full flex-wrap justify-end gap-1.5">{tools}</div> : null}
      </header>
    );
  }
  return (
    <header className="border-b border-border bg-surface px-4 py-1.5 md:hidden">
      <div className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="justify-self-start">{mobile?.leadingAction}</div>
        <h1 className="min-w-0 text-center text-lg leading-tight font-semibold">{heading}</h1>
        {headerTools ? <div className="justify-self-end">{tools}</div> : null}
        {headerTools ? null : (
          <Link
            href="/settings"
            className={`${iconTarget} justify-self-end`}
            aria-label="Profile and settings"
          >
            <Avatar src={member.avatarUrl} name={member.name} size={32} />
          </Link>
        )}
      </div>
      {tools && !headerTools ? (
        <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5">{tools}</div>
      ) : null}
    </header>
  );
}

export function MobileAppNavigation({ active }: { active?: string | undefined }) {
  const section = active && active in sections ? sections[active as keyof typeof sections] : undefined;
  return <MobileNavigation {...(section ? { active: section } : {})} />;
}

export function MobilePager({
  slides,
  label,
  stableHeight = false,
}: {
  slides: readonly { key: string; label: string; content: ReactNode }[];
  label: string;
  stableHeight?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const index = Math.min(selected, slides.length - 1);
  const slide = slides[index];
  if (!slide) return null;
  function showSlide(page: number) {
    const scroller = track.current;
    const target = scroller?.children.item(page) as HTMLElement | null;
    if (scroller && target) {
      scroller.scrollTo({
        left: target.offsetLeft,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    } else {
      setSelected(page);
    }
  }
  return (
    <section aria-label={label} className="min-w-0 md:hidden">
      {stableHeight ? (
        <div
          ref={track}
          className="relative -mr-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pr-4"
          style={{ scrollbarWidth: "none" }}
          onScroll={(event) => {
            const scroller = event.currentTarget;
            const closest = Array.from(scroller.children).reduce(
              (nearest, card, page) =>
                Math.abs((card as HTMLElement).offsetLeft - scroller.scrollLeft) <
                Math.abs((scroller.children[nearest] as HTMLElement).offsetLeft - scroller.scrollLeft)
                  ? page
                  : nearest,
              0,
            );
            setSelected(closest);
          }}
        >
          {slides.map((item, page) => (
            <div
              key={item.key}
              className="min-w-0 shrink-0 basis-[calc(100%-1rem)] snap-start"
              inert={page !== index}
            >
              {item.content}
            </div>
          ))}
        </div>
      ) : (
        <div
          className="touch-pan-y"
          onTouchStart={(event) => {
            const touch = event.touches[0];
            if (touch) swipe.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(event) => {
            const start = swipe.current;
            const touch = event.changedTouches[0];
            swipe.current = null;
            if (!start || !touch) return;
            const dx = touch.clientX - start.x;
            if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
            setSelected(Math.max(0, Math.min(slides.length - 1, index + (dx < 0 ? 1 : -1))));
          }}
        >
          {slide.content}
        </div>
      )}
      {slides.length > 1 ? (
        <fieldset
          className={`flex flex-wrap items-center justify-center ${stableHeight ? "-mb-3" : ""}`}
          aria-label={`${label} pages`}
        >
          {slides.map((item, page) => (
            <button
              key={item.key}
              type="button"
              aria-label={`Show ${item.label}`}
              aria-pressed={index === page}
              onClick={() => showSlide(page)}
              className={`grid h-11 place-items-center rounded-sm px-1 ${focus}`}
            >
              <span
                aria-hidden="true"
                className={`h-1 rounded-full ${index === page ? "w-7 bg-charcoal" : "w-2 bg-gray-300"}`}
              />
            </button>
          ))}
        </fieldset>
      ) : null}
    </section>
  );
}
