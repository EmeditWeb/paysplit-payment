import { createDb, members } from "@paysplit/db";
import { describe, expect, it } from "vitest";
import { createAccountStore } from "./account-store.js";
import { createAdminStore } from "./admin-store.js";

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
        expect(await store.setUsername(ada.id, name)).toBe(true);
        expect(await store.takenUsernames([name, `${name}x`])).toEqual([name]);
        // A refused write ends a Postgres transaction, so this one gets its own savepoint.
        const taken = await tx
          .transaction(async (inner) => {
            const free = await createAccountStore(inner as unknown as typeof db).setUsername(bola.id, name);
            if (!free) throw undo;
            return free;
          })
          .catch((err) => err !== undo);
        expect(taken).toBe(false);

        expect((await tx.select({ id: members.accountId }).from(members)).every((m) => m.id)).toBe(true);
        throw undo;
      }),
    ).rejects.toBe(undo);
  });
});
