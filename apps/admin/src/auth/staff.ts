import { currentUser } from "@clerk/nextjs/server";
import { can, type Permission, roleFrom } from "@paysplit/contracts";
import { redirect } from "next/navigation";

/**
 * The signed-in staff member, or a redirect. Roles live in Clerk public metadata ({ "role": "admin" }),
 * which only the Clerk dashboard or backend can set, so a member cannot grant themselves access.
 */
export async function requireStaff(permission: Permission = "admin:access") {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const role = roleFrom(user.publicMetadata);
  if (!can(role, permission)) redirect("/sign-in?denied=1");
  return { user, role };
}
