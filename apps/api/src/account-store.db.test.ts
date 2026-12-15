import { createDb, members, sql } from "@paysplit/db";
import { describe, expect, it } from "vitest";
import { createAccountStore } from "./account-store.js";
import { createAdminStore } from "./admin-store.js";
import { createPaymentPinStore } from "./payment-pin-store.js";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("accounts in Postgres", { timeout: 30_000 }, () => {
  it("makes one account ID per member, even when two pages load at once, and keeps usernames unique", async () => {
    const db = createDb(url as string);
    const undo = new Error("undo");
    const person = (id: string) => ({
      id: `test_${id}_${crypto.randomUUID()}`,
      email: "t@example.com",
      firstName: "T",
      lastName: "Est",
      publicMetadata: {},
    });
    // Everything is rolled back, so nothing is left in the shared database.
    await expect(
      db.transaction(async (tx) => {
        const store = createAccountStore(tx as unknown as typeof db);
        const [ada, bola] = [person("a"), person("b")];
        const [first, again] = await Promise.all([store.ensure(ada), store.ensure(ada)]);
        expect(first.accountId).toMatch(/^[1-9]\d{8}$/);
        expect(again.accountId).toBe(first.accountId);
        expect((await store.ensure(bola)).accountId).not.toBe(first.accountId);
        // Staff find a member by the ID they quote.
        const search = (text: string) =>
          createAdminStore(tx as unknown as typeof db).members({
            limit: 5,
            after: null,
            status: "all",
            search: text,
          });
        expect((await search(first.accountId)).rows.map((m) => m.id)).toEqual([ada.id]);

        const name = `t${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
        expect(await store.setUsername(ada.id, name)).toBe("saved");
        expect(await store.takenUsernames([name, `${name}x`])).toEqual([name]);
        // A refused write ends a Postgres transaction, so this one gets its own savepoint.
        const taken = await tx
          .transaction(async (inner) => {
            const free = await createAccountStore(inner as unknown as typeof db).setUsername(bola.id, name);
            if (free === "taken") throw undo;
            return free;
          })
          .catch((err) => (err === undo ? "taken" : err));
        expect(taken).toBe("taken");

        // The first username was free; this change starts the 6-month wait, so the next is refused.
        expect(await store.setUsername(ada.id, `${name}b`)).toBe("saved");
        const locked = await store.setUsername(ada.id, `${name}c`);
        expect(locked).toMatchObject({ lockedUntil: expect.any(Date) });

        // Payment PIN: 5 wrong tries sent at once are counted one by one, and the fifth locks it.
        const pins = createPaymentPinStore(tx as unknown as typeof db);
        await pins.save(ada.id, "right");
        const tries = await Promise.all([1, 2, 3, 4, 5].map(() => pins.check(ada.id, "wrong")));
        expect(tries.filter((t) => typeof t === "object" && "lockedUntil" in t)).toHaveLength(1);
        expect(await pins.check(ada.id, "right")).toMatchObject({ lockedUntil: expect.any(Date) });
        await pins.save(ada.id, "new");
        expect(await pins.check(ada.id, "wrong")).toEqual({ triesLeft: 4 });
        expect(await pins.check(ada.id, "new")).toBe("ok");
        expect(await pins.check(ada.id, "wrong")).toEqual({ triesLeft: 4 });

        expect((await tx.select({ id: members.accountId }).from(members)).every((m) => m.id)).toBe(true);
        throw undo;
      }),
    ).rejects.toBe(undo);
  });

  it("deletes a member with no money history, log included, and closes one with money history", async () => {
    const db = createDb(url as string);
    const undo = new Error("undo");
    const person = (id: string) => ({
      id: `test_${id}_${crypto.randomUUID()}`,
      email: "t@example.com",
      firstName: "Tee",
      lastName: "Est",
      publicMetadata: {},
    });
    await expect(
      db.transaction(async (tx) => {
        const t = tx as unknown as typeof db;
        const store = createAccountStore(t);
        const [quiet, paid, other] = [person("q"), person("p"), person("o")];
        for (const p of [quiet, paid, other]) await store.ensure(p);
        for (const p of [quiet, paid, other])
          await t.execute(sql`insert into audit_log (actor_id, actor_name, category, action, member_id, detail)
            values (${p.id}, 'Tee Est', 'auth', 'sign_in', ${p.id}, 'Signed in')`);
        await createPaymentPinStore(t).save(quiet.id, "hash");
        await t.execute(sql`insert into salary_payments (member_id, provider, provider_reference, amount_kobo, received_at)
          values (${paid.id}, 'simulated', ${`ref_${paid.id}`}, 100, now())`);
        const logRows = async (id: string) =>
          Number(
            (
              await t.execute<{ n: number }>(
                sql`select count(*)::int as n from audit_log where member_id = ${id}`,
              )
            ).rows[0]?.n,
          );

        expect(await store.erase(quiet.id)).toBe("deleted");
        expect(await store.exists(quiet.id)).toBe(false);
        expect(await logRows(quiet.id)).toBe(0);
        expect(await store.erase(quiet.id)).toBe("unknown");

        expect(await store.erase(paid.id)).toBe("closed");
        const [closed] = await t.select().from(members).where(sql`${members.id} = ${paid.id}`);
        expect(closed).toMatchObject({ firstName: "Closed", lastName: "account", phoneNumber: null });
        expect(closed?.closedAt).toBeInstanceOf(Date);
        expect(closed?.email).not.toContain("example.com");
        expect(await logRows(paid.id)).toBe(2);

        // Erasing one member never opens the log for anyone else.
        await expect(
          t.transaction((inner) => inner.execute(sql`delete from audit_log where member_id = ${other.id}`)),
        ).rejects.toThrow();
        expect(await logRows(other.id)).toBe(1);
        throw undo;
      }),
    ).rejects.toBe(undo);
  });
});
