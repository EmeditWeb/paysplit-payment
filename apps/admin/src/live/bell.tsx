"use client";

import { useAuth } from "@clerk/nextjs";
import type { StaffNotification, StaffNotifications } from "@paysplit/contracts";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/screens/admin";
import { call } from "./api";

/** Fired by the live connection when anything changes, so the bell reloads its list. */
export const liveEvent = "paysplit-live";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });

/**
 * The staff bell: verifications waiting for review, new verifications, payday salaries and failed transfers.
 * Each staff member has their own unread dot. It updates live, with no polling.
 */
export function StaffBell() {
  const { getToken } = useAuth();
  const [list, setList] = useState<StaffNotifications>({ data: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const found = await call<StaffNotifications>(await getToken(), "/v1/admin/notifications").catch(
      () => null,
    );
    if (found) setList(found);
  }, [getToken]);

  useEffect(() => {
    void load();
    const reload = () => void load();
    window.addEventListener(liveEvent, reload);
    return () => window.removeEventListener(liveEvent, reload);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function read(note: StaffNotification) {
    setOpen(false);
    if (note.read) return;
    setList((now) => ({
      data: now.data.map((n) => (n.id === note.id ? { ...n, read: true } : n)),
      unread: Math.max(0, now.unread - 1),
    }));
    await call(await getToken(), `/v1/admin/notifications/${note.id}/read`, { method: "POST" }).catch(
      () => {},
    );
  }

  async function readAll() {
    setList((now) => ({ data: now.data.map((n) => ({ ...n, read: true })), unread: 0 }));
    await call(await getToken(), "/v1/admin/notifications/read-all", { method: "POST" }).catch(() => {});
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={list.unread ? `Notifications, ${list.unread} unread` : "Notifications"}
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((now) => !now)}
        className={`relative inline-grid size-11 shrink-0 place-items-center rounded-xl border border-border hover:bg-gray-50 ${focus}`}
      >
        <Icon name="bell" />
        {list.unread ? (
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold text-white">
            {list.unread > 9 ? "9+" : list.unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <section
          aria-label="Notifications"
          className="absolute right-0 z-30 mt-2 grid max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] grid-rows-[auto_1fr] overflow-hidden rounded-2xl border border-border bg-surface shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {list.unread ? (
              <button
                type="button"
                onClick={() => void readAll()}
                className={`text-xs text-primary-700 hover:underline ${focus}`}
              >
                Mark all as read
              </button>
            ) : null}
          </div>
          {list.data.length ? (
            <ul className="overflow-y-auto">
              {list.data.map((note) => (
                <li key={note.id} className="border-b border-border last:border-b-0">
                  <Link
                    href={note.memberId ? `/users/${note.memberId}` : "/users"}
                    onClick={() => void read(note)}
                    className={`grid gap-1 px-4 py-3 text-left hover:bg-gray-50 ${focus}`}
                  >
                    <span className="flex items-start gap-2">
                      {note.read ? null : (
                        <>
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-500"
                          />
                          <span className="sr-only">Unread: </span>
                        </>
                      )}
                      <span className={`text-sm ${note.read ? "" : "font-semibold"}`}>{note.title}</span>
                    </span>
                    <span className="text-xs text-gray-700">{note.body}</span>
                    <span className="text-[11px] text-gray-500">{when(note.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-gray-700">Nothing new.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
