import { auth, currentUser } from "@clerk/nextjs/server";
import { can, type Permission, roleFrom, type TwoFactorState } from "@paysplit/contracts";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiUrl } from "@/live/api";

/** Whether this sign-in still owes a two-factor code. null when the API can't be reached: it refuses the rest anyway. */
const loadTwoFactor = cache(async (): Promise<TwoFactorState | null> => {
  const token = await (await auth()).getToken();
  const res = await fetch(`${apiUrl}/v1/two-factor`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  return res?.ok ? ((await res.json()) as TwoFactorState) : null;
});

/**
 * The signed-in staff member, or a redirect. Roles live in Clerk public metadata ({ "role": "admin" }),
 * which only the Clerk dashboard or backend can set, so a member cannot grant themselves access.
 */
export async function requireStaff(permission: Permission = "admin:access") {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const role = roleFrom(user.publicMetadata);
  if (!can(role, permission)) redirect("/sign-in?denied=1");
  if ((await loadTwoFactor())?.passed === false) redirect("/sign-in?step=two-factor");
  return { user, role };
}
