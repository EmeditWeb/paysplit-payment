import { createDb, members } from "@paysplit/db";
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
});
