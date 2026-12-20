"use client";

import { useAuth } from "@clerk/nextjs";
import { type AnnouncementInput, type AnnouncementResult, announcementPages } from "@paysplit/contracts";
import { Button, Input, Modal, Select, Toast } from "@paysplit/ui";
import { type FormEvent, useId, useState } from "react";
import { call } from "./api";

const pages = Object.entries(announcementPages).map(([value, { label }]) => ({ value, label }));

/** Writes one message, shows it back, and only then sends it to every user's bell. */
export function MessageAll() {
  const { getToken } = useAuth();
  const formId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AnnouncementInput | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<number | null>(null);

  function start() {
    setDraft(null);
    setChecking(false);
    setError("");
    setSentTo(null);
    setOpen(true);
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setDraft({
      title: String(form.get("title")).trim(),
      body: String(form.get("body")).trim(),
      page: String(form.get("page")) as AnnouncementInput["page"],
      // Kept for the whole message, so sending again after a lost answer can't reach anyone twice.
      key: draft?.key ?? crypto.randomUUID(),
    });
    setError("");
    setChecking(true);
  }
  async function send() {
    setBusy(true);
    setError("");
    try {
      setSentTo((await call<AnnouncementResult>(await getToken(), "/v1/admin/announcements", draft)).sentTo);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sent = sentTo !== null;
  return (
    <>
      <Button size="sm" className="h-11!" onClick={start}>
        Message all users
      </Button>
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={sent ? "Message sent" : checking ? "Send this to all users?" : "Message all users"}
        description={
          sent
            ? ""
            : checking
              ? "It goes to every open account and can't be taken back."
              : "It shows in each user's bell in the app. It isn't emailed."
        }
        actions={
          sent ? (
            <Button onClick={() => setOpen(false)}>Done</Button>
          ) : checking ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setChecking(false)}>
                Edit
              </Button>
              <Button disabled={busy} onClick={() => void send()}>
                {busy ? "Sending…" : "Send to all users"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form={formId}>
                Review
              </Button>
            </>
          )
        }
      >
        {sent ? (
          <Toast tone="success" title={`Sent to ${sentTo} ${sentTo === 1 ? "user" : "users"}`} />
        ) : checking && draft ? (
          <div className="grid gap-3">
            <div className="rounded-xl border border-border p-4">
              <p className="font-medium [overflow-wrap:anywhere]">{draft.title}</p>
              <p className="mt-1 text-sm text-gray-700 [overflow-wrap:anywhere]">{draft.body}</p>
            </div>
            <p className="text-sm">
              Opens: <strong>{announcementPages[draft.page].label}</strong>
            </p>
            {error ? <Toast tone="danger" title={error} /> : null}
          </div>
        ) : (
          <form id={formId} onSubmit={review} className="grid gap-4">
            <Input
              name="title"
              label="Title"
              defaultValue={draft?.title}
              minLength={3}
              maxLength={80}
              required
            />
            <div className="grid gap-2">
              <label htmlFor={bodyId} className="text-sm font-medium text-field-label">
                Message
              </label>
              <textarea
                id={bodyId}
                name="body"
                defaultValue={draft?.body}
                minLength={5}
                maxLength={300}
                rows={4}
                required
                className="w-full rounded-xl border border-border bg-surface p-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              />
            </div>
            <Select
              name="page"
              label="Page it opens"
              options={pages}
              defaultValue={draft?.page ?? "dashboard"}
            />
          </form>
        )}
      </Modal>
    </>
  );
}
