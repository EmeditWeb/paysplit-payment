import { auditLog, createDb, type Db, eq, kycChecks, members, salaryPayments } from "@paysplit/db";
import { describe, expect, it } from "vitest";
import { createAdminStore } from "./admin-store.js";
import { createKycStore } from "./kyc-store.js";

const url = process.env.DATABASE_URL;
const undo = new Error("undo");

// Against the real database, in a transaction that is always rolled back. Skipped when DATABASE_URL is not set.
describe.skipIf(!url)("staff data in Postgres", { timeout: 60_000 }, () => {
  const rolledBack = (work: (tx: Db) => Promise<void>) =>
    createDb(url as string)
      .transaction(async (t) => {
        await work(t as unknown as Db);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });
  const stamp = () => crypto.randomUUID().replaceAll("-", "");

  it("logs a provider event once, even when it arrives twice", async () => {
    await rolledBack(async (tx) => {
      const store = createAdminStore(tx);
      const eventId = `msg_${stamp()}`;
      const entry = {
        actorId: "system",
        actorName: "PaySplit",
        category: "auth" as const,
        action: "sign_in" as const,
        memberId: null,
        detail: "Signed in",
        eventId,
      };
      await store.recordAudit(entry);
      await store.recordAudit(entry);
      expect(await tx.select().from(auditLog).where(eq(auditLog.eventId, eventId))).toHaveLength(1);
    });
  });

  it("pages through members without missing or repeating any, and filters them", async () => {
    await rolledBack(async (tx) => {
      const tag = stamp();
      const person = (n: number, kycStatus: "approved" | "pending_review" | "not_started") => ({
        id: `user_${tag}${n}`,
        email: `${tag}@example.com`,
        firstName: "T",
        lastName: `Est${n}`,
        kycStatus,
        // The same moment for all, so the id has to break the tie.
        createdAt: new Date("2026-01-01T00:00:00Z"),
      });
      await tx
        .insert(members)
        .values([person(1, "approved"), person(2, "pending_review"), person(3, "not_started")]);
      await tx.insert(salaryPayments).values(
        [1, 2].map((n) => ({
          memberId: `user_${tag}1`,
          provider: "simulated" as const,
          providerReference: `${tag}${n}`,
          amountKobo: 100_000n,
          receivedAt: new Date(),
        })),
      );
      const store = createAdminStore(tx);
      const first = await store.members({ limit: 2, after: null, status: "all", search: tag });
      const second = await store.members({ limit: 2, after: first.next, status: "all", search: tag });
      expect([...first.rows, ...second.rows].map((m) => m.lastName)).toEqual(["Est3", "Est2", "Est1"]);
      expect(second.next).toBeNull();
      expect(second.rows[0]?.receivedKobo).toBe(200_000n);

      const named = async (status: "verified" | "unverified" | "review") =>
        (await store.members({ limit: 9, after: null, status, search: tag })).rows.map((m) => m.lastName);
      expect(await named("verified")).toEqual(["Est1"]);
      expect(await named("review")).toEqual(["Est2"]);
      expect(await named("unverified")).toEqual(["Est3", "Est2"]);

      const paid = await store.salaries({ limit: 1, after: null });
      expect(paid.rows[0]).toMatchObject({ memberName: "T Est1", amountKobo: 100_000n, split: null });
      const rest = await store.salaries({ limit: 1, after: paid.next });
      expect(rest.rows[0]?.id).not.toBe(paid.rows[0]?.id);
      expect((await store.summary()).receivedKobo).toBeGreaterThanOrEqual(200_000n);
    });
  });

  it("lets only the first decision through, and never changes the audit log", async () => {
    await rolledBack(async (tx) => {
      const id = `user_${stamp()}`;
      await tx
        .insert(members)
        .values({ id, email: "t@example.com", firstName: "T", lastName: "Est", kycStatus: "pending_review" });
      const [check] = await tx
        .insert(kycChecks)
        .values({
          memberId: id,
          method: "bvn",
          provider: "dojah",
          idNumberMasked: "222****2222",
          idNumberHash: stamp(),
          idNumberEncrypted: "x",
          status: "pending_review",
        })
        .returning();
      const entry = { actorId: "staff", actorName: "Staff", memberId: id, detail: null };
      const kyc = createKycStore(tx);
      const decide = (status: "approved" | "rejected") =>
        kyc.recordReview(
          check?.id as string,
          id,
          { status, reason: null },
          { ...entry, action: status === "approved" ? "kyc_approved" : "kyc_rejected" },
        );
      expect(await decide("approved")).toBe(true);
      expect(await decide("rejected")).toBe(false);
      const state = await kyc.state(id);
      expect([state.member?.kycStatus, state.check?.status]).toEqual(["approved", "approved"]);
      expect(state.check?.decidedAt).not.toBeNull();

      const log = await createAdminStore(tx).auditLog(
        { limit: 1, after: null },
        { category: null, memberId: id },
      );
      expect(log.rows[0]).toMatchObject({ action: "kyc_approved", memberName: "T Est", actorName: "Staff" });
      for (const change of [
        (inner: Db) => inner.update(auditLog).set({ actorName: "Someone" }).where(eq(auditLog.memberId, id)),
        (inner: Db) => inner.delete(auditLog).where(eq(auditLog.memberId, id)),
      ])
        await expect(tx.transaction(async (inner) => change(inner as unknown as Db))).rejects.toThrow();

      // After 90 days, everything but staff actions can go; nothing newer, and no staff action ever.
      const old = new Date(Date.now() - 100 * 86_400_000);
      const base = { actorId: "system", actorName: "PaySplit", memberId: id, detail: "test" };
      await tx.insert(auditLog).values([
        { ...base, category: "system", action: "daily_check", createdAt: old },
        { ...base, category: "auth", action: "sign_in", createdAt: new Date() },
        { ...base, category: "staff", action: "kyc_rejected", createdAt: old },
      ]);
      expect(await createAdminStore(tx).purgeOldLogs()).toBeGreaterThanOrEqual(1);
      const left = await createAdminStore(tx).auditLog(
        { limit: 10, after: null },
        { category: null, memberId: id },
      );
      expect(left.rows.map((r) => r.action).sort()).toEqual(["kyc_approved", "kyc_rejected", "sign_in"]);
      expect(await createAdminStore(tx).logCounts(id)).toMatchObject({ staff: 1, auth: 1, system: 0 });
      await expect(
        tx.transaction(async (inner) =>
          (inner as unknown as Db).delete(auditLog).where(eq(auditLog.action, "sign_in")),
        ),
      ).rejects.toThrow();
    });
  });
});
