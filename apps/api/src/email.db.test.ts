import { createDb, type Db, emailOutbox, eq, members } from "@paysplit/db";
import { describe, expect, it } from "vitest";
import { createEmailStore, queueEmail } from "./email.js";

const url = process.env.DATABASE_URL;
const undo = new Error("undo");

// Against the real database, in a transaction that is always rolled back. Skipped when DATABASE_URL is not set.
describe.skipIf(!url)("the email queue in Postgres", { timeout: 60_000 }, () => {
  const rolledBack = (work: (tx: Db, memberId: string) => Promise<void>) =>
    createDb(url as string)
      .transaction(async (t) => {
        const tx = t as unknown as Db;
        const memberId = `user_E${crypto.randomUUID().replaceAll("-", "")}`;
        await tx
          .insert(members)
          .values({ id: memberId, email: "e@example.com", firstName: "Ema", lastName: "Il" });
        await work(tx, memberId);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });
  const email = (key: string) =>
    ({
      key,
      subject: "Transfer\r\nBcc: x@evil.example failed",
      body: "It came back.",
      follows: "always",
    }) as const;
  const rows = (tx: Db, memberId: string) =>
    tx.select().from(emailOutbox).where(eq(emailOutbox.memberId, memberId));

  it("saves each event once, on one line, and never one whose transaction rolled back", async () => {
    await rolledBack(async (tx, memberId) => {
      const key = `payout-failed:${memberId}`;
      await queueEmail(tx, memberId, email(key));
      await queueEmail(tx, memberId, email(key));
      await tx
        .transaction(async (inner) => {
          await queueEmail(inner as unknown as Db, memberId, email(`salary:${memberId}`));
          throw undo;
        })
        .catch(() => {});
      const saved = await rows(tx, memberId);
      expect(saved.map((r) => r.key)).toEqual([key]);
      expect(saved[0]?.subject).toBe("Transfer Bcc: x@evil.example failed");
    });
  });

  it("follows the member's email switch", async () => {
    await rolledBack(async (tx, memberId) => {
      await tx
        .update(members)
        .set({ notificationPreferences: { email: false } })
        .where(eq(members.id, memberId));
      await queueEmail(tx, memberId, { ...email(`salary:${memberId}`), follows: "email" });
      await queueEmail(tx, memberId, email(`payout-failed:${memberId}`));
      expect((await rows(tx, memberId)).map((r) => r.key)).toEqual([`payout-failed:${memberId}`]);
    });
  });

  it("hands an email to one sender at a time, retries it, and stops after 3 tries", async () => {
    await rolledBack(async (tx, memberId) => {
      const store = createEmailStore(tx);
      await store.queue(memberId, email(`payout-failed:${memberId}`));
      const [first] = await store.claim(memberId, 10);
      expect(first).toMatchObject({ to: "e@example.com", firstName: "Ema" });
      expect(await store.claim(memberId, 10)).toEqual([]);
      expect(await store.failed(first?.id as string, "refused")).toBe(false);
      await store.claim(memberId, 10);
      expect(await store.failed(first?.id as string, "refused")).toBe(false);
      await store.claim(memberId, 10);
      expect(await store.failed(first?.id as string, "refused")).toBe(true);
      expect(await store.claim(memberId, 10)).toEqual([]);
      expect((await rows(tx, memberId))[0]).toMatchObject({ status: "failed", tries: 3, error: "refused" });
    });
  });

  it("sends at most 20 emails an hour to one member", async () => {
    await rolledBack(async (tx, memberId) => {
      const store = createEmailStore(tx);
      for (let i = 0; i < 21; i++) await store.queue(memberId, email(`test:${memberId}:${i}`));
      const claimed = await store.claim(memberId, 25);
      for (const e of claimed.slice(0, 20)) await store.sent(e.id);
      await store.failed(claimed[20]?.id as string, "try later");
      expect(await store.claim(memberId, 25)).toEqual([]);
    });
  });
});
