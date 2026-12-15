import { notificationPreferencesFrom } from "@paysplit/contracts";
import { type Db, emailOutbox, eq, members, sql } from "@paysplit/db";
import nodemailer from "nodemailer";
import { logActivity } from "./activity.js";
import type { Logger } from "./logger.js";
import type { Services } from "./services.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * An email about one event. `key` names the event (for example `payout-failed:<reference>`), so the same event is
 * emailed once however often it is reported. `follows` says which of the member's switches can turn it off.
 */
export type EmailInput = {
  key: string;
  subject: string;
  body: string;
  /** A path in the web app, shown as a button. */
  link?: string;
  follows: "email" | "security" | "always";
};

export type QueuedEmail = {
  id: string;
  memberId: string;
  to: string;
  firstName: string;
  subject: string;
  body: string;
  link: string | null;
};

/** Sends one message. In tests a fake collects them instead. */
export type Mailer = {
  webUrl: string;
  send(message: { to: string; subject: string; text: string; html: string }): Promise<void>;
};

export type EmailStore = {
  /** Saves an email to send, unless the member turned that kind off or it was saved already. */
  queue(memberId: string, email: EmailInput): Promise<void>;
  /** Marks up to `limit` waiting emails as being sent and returns them. Skips members who had 20 in the last hour. */
  claim(memberId: string | null, limit: number): Promise<QueuedEmail[]>;
  sent(id: string): Promise<void>;
  /** Records a failed try. Returns true when it was the last one allowed. */
  failed(id: string, error: string): Promise<boolean>;
  /** Gives up on emails a stopped instance left half sent, so they are never sent twice. Returns how many. */
  abandonStuck(): Promise<number>;
};

const maxTries = 3;
const perHour = 20;

/** Saves an email inside the caller's transaction, so it only exists if the event it describes was saved too. */
export async function queueEmail(tx: Tx | Db, memberId: string, email: EmailInput) {
  // One statement, checking the member's switch in the database. Both switches are on unless the member turned them off.
  const allowed =
    email.follows === "always"
      ? sql`true`
      : sql`coalesce((m.notification_preferences ->> ${email.follows})::boolean, true)`;
  await tx.execute(sql`
    insert into email_outbox (member_id, key, subject, body, link)
    select m.id, ${email.key}, ${oneLine(email.subject)}, ${email.body}, ${email.link ?? null}
    from members m where m.id = ${memberId} and m.closed_at is null and ${allowed}
    on conflict (key) do nothing`);
}

export function createEmailStore(db: Db): EmailStore {
  return {
    queue: (memberId, email) => queueEmail(db, memberId, email),
    async claim(memberId, limit) {
      const { rows } = await db.execute<{
        id: string;
        member_id: string;
        subject: string;
        body: string;
        link: string | null;
        email: string;
        first_name: string;
      }>(sql`
        update email_outbox e set status = 'sending', tries = e.tries + 1
        from members m
        where m.id = e.member_id and e.id in (
          select o.id from email_outbox o
          where o.status = 'pending' ${memberId ? sql`and o.member_id = ${memberId}` : sql``}
            and (select count(*) from email_outbox r
                 where r.member_id = o.member_id and r.sent_at > now() - interval '1 hour') < ${perHour}
          order by o.created_at limit ${limit}
          for update skip locked)
        returning e.id, e.member_id, e.subject, e.body, e.link, m.email, m.first_name`);
      return rows.map((r) => ({
        id: r.id,
        memberId: r.member_id,
        to: r.email,
        firstName: r.first_name,
        subject: r.subject,
        body: r.body,
        link: r.link,
      }));
    },
    async sent(id) {
      await db
        .update(emailOutbox)
        .set({ status: "sent", sentAt: new Date(), error: null })
        .where(eq(emailOutbox.id, id));
    },
    async failed(id, error) {
      const [row] = await db
        .update(emailOutbox)
        .set({
          status: sql`case when ${emailOutbox.tries} >= ${maxTries} then 'failed' else 'pending' end`,
          error: error.slice(0, 300),
        })
        .where(eq(emailOutbox.id, id))
        .returning({ status: emailOutbox.status });
      return row?.status === "failed";
    },
    async abandonStuck() {
      const { rows } = await db.execute(sql`
        update email_outbox set status = 'failed', error = 'Stopped while sending, so not sent again'
        where status = 'sending' and created_at < now() - interval '1 hour' returning id`);
      return rows.length;
    },
  };
}

/** No new lines in a subject, so text from a name can't add email headers. */
const oneLine = (text: string) =>
  text
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 150);

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

const testNote = "Test mode. No real money moved.";

/** The plain text and HTML versions of an email. Everything from the database is escaped in the HTML. */
export function renderEmail(email: QueuedEmail, webUrl: string) {
  // A link that resolves to another site (such as "/\\evil.example") falls back to PaySplit's home page.
  const resolved = email.link ? new URL(email.link, webUrl) : null;
  const url = resolved && resolved.origin === new URL(webUrl).origin ? resolved.toString() : webUrl;
  const greeting = email.firstName ? `Hi ${email.firstName},` : "Hi,";
  const text = [greeting, "", email.body, "", `Open PaySplit: ${url}`, "", testNote].join("\n");
  const paragraphs = email.body
    .split(/\n+/)
    .map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`)
    .join("");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f8fc;font-family:Segoe UI,Arial,sans-serif;color:#0b1b3f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:14px;padding:28px" cellpadding="0" cellspacing="0"><tr><td>
<p style="margin:0 0 20px;font-size:20px;font-weight:700;color:#1f4fd8">PaySplit</p>
<p style="margin:0 0 12px">${escapeHtml(greeting)}</p>
${paragraphs}
<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#1f4fd8;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;display:inline-block">Open PaySplit</a></p>
<p style="margin:0;font-size:13px;color:#5b6b86">${testNote}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: email.subject, text, html };
}

/** Sends through ZeptoMail's SMTP server. Each message waits at most 10 seconds. */
export function createSmtpMailer(opts: { password: string; from: string; webUrl: string }): Mailer {
  const transport = nodemailer.createTransport({
    host: "smtp.zeptomail.com",
    port: 465,
    secure: true,
    auth: { user: "emailapikey", pass: opts.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  });
  return {
    webUrl: opts.webUrl,
    async send(message) {
      await transport.sendMail({ from: opts.from, ...message });
    },
  };
}

/**
 * Queues an email about something already saved, such as a security change, and sends it after the answer has gone.
 * Never throws: the change it describes stands either way.
 */
export const emailAfter = (s: Services, memberId: string, email: EmailInput) =>
  s.background(
    s.email
      .queue(memberId, email)
      .then(() => sendEmails(s, memberId))
      .catch(() => {}),
  );

/**
 * Sends waiting emails: one member's after something changed for them, or everyone's from the daily check. Never
 * throws, and never touches money: by the time an email is sent, what it describes is already saved.
 */
export async function sendEmails(s: Services, memberId: string | null = null, log?: Pick<Logger, "warn">) {
  if (!s.mailer) return 0;
  let sent = 0;
  try {
    for (const email of await s.email.claim(memberId, memberId ? 10 : 200)) {
      try {
        await s.mailer.send({ to: email.to, ...renderEmail(email, s.mailer.webUrl) });
        await s.email.sent(email.id);
        sent++;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        // The id only: never the address or what the email says.
        log?.warn({ emailId: email.id }, "email: send failed");
        if (await s.email.failed(email.id, reason))
          logActivity(s, {
            category: "system",
            level: "warning",
            action: "email_failed",
            memberId: email.memberId,
            detail: `An email ("${email.subject}") couldn't be sent after ${maxTries} tries`,
          });
      }
    }
  } catch (err) {
    log?.warn({ err }, "email: couldn't read the queue");
  }
  return sent;
}
