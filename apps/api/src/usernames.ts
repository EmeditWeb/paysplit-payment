import { randomInt } from "node:crypto";
import { UsernameInput } from "@paysplit/contracts";

// "José" becomes "jose"; anything that can't be in a username is dropped.
const plain = (name: string) =>
  name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Usernames a member might like, best first. Ones with digits come last, for when the plain ones are taken. */
export function usernameIdeas(firstName: string, lastName: string, digits = () => randomInt(10, 1000)) {
  const [first, last] = [plain(firstName), plain(lastName)];
  const base = first || last || "member";
  const ideas = [
    `${first}${last}`,
    `${first}_${last}`,
    `${first.slice(0, 1)}${last}`,
    `${last}_${first}`,
    ...Array.from({ length: 4 }, () => `${base.slice(0, 16)}${digits()}`),
  ];
  return [...new Set(ideas)].filter((username) => UsernameInput.safeParse({ username }).success);
}

/**
 * When a changed username can be changed again: 6 calendar months later, on the same day or the month's last day.
 * Always worked out with the server's clock, so a member can't get round it by changing their phone's date.
 */
export function usernameChangeableAt(changedAt: Date | null): Date | null {
  if (!changedAt) return null;
  const next = new Date(changedAt);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 6);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}
