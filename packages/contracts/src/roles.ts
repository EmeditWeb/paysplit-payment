// Role-based access control. One map, used by the admin app (to decide what to show) and by the API
// (to decide what to allow). The API check is the one that protects data; the UI check only hides controls.

export const roles = ["customer", "support", "admin"] as const;
export type Role = (typeof roles)[number];

/** Every permission and the roles that hold it. Add a permission here before using it anywhere. */
export const permissions = {
  "admin:access": ["support", "admin"],
  "users:read": ["support", "admin"],
  "reminders:send": ["admin"],
  "announcements:send": ["admin"],
  "split-runs:read": ["support", "admin"],
  "audit-log:read": ["support", "admin"],
  "kyc:review": ["admin"],
  "pay-ins:create": ["admin"],
  "roles:manage": ["admin"],
  "settings:manage": ["admin"],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof permissions;

/**
 * Reads the role from a user's public metadata (set only by the server or the Clerk dashboard, never by the user).
 * Anything missing or unknown is a customer, so a bad value can never grant admin access.
 */
export function roleFrom(metadata: unknown): Role {
  const value = (metadata as { role?: unknown } | null | undefined)?.role;
  return roles.includes(value as Role) ? (value as Role) : "customer";
}

export function can(role: Role, permission: Permission): boolean {
  return (permissions[permission] as readonly Role[]).includes(role);
}
