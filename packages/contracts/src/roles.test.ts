import { describe, expect, it } from "vitest";
import { can, permissions, roleFrom, roles } from "./roles.js";

describe("roles", () => {
  it("treats missing, unknown or malformed metadata as a customer", () => {
    for (const metadata of [
      undefined,
      null,
      {},
      { role: "superadmin" },
      { role: 1 },
      "admin",
      { role: ["admin"] },
    ]) {
      expect(roleFrom(metadata)).toBe("customer");
    }
  });

  it("reads a known role", () => {
    expect(roleFrom({ role: "support" })).toBe("support");
    expect(roleFrom({ role: "admin" })).toBe("admin");
  });

  it("never lets a customer into the admin side", () => {
    for (const permission of Object.keys(permissions) as (keyof typeof permissions)[]) {
      expect(can("customer", permission)).toBe(false);
    }
  });

  it("keeps support read-only and gives admin everything", () => {
    expect(can("support", "users:read")).toBe(true);
    expect(can("support", "pay-ins:create")).toBe(false);
    expect(can("support", "roles:manage")).toBe(false);
    for (const permission of Object.keys(permissions) as (keyof typeof permissions)[]) {
      expect(can("admin", permission)).toBe(true);
    }
  });

  it("only uses roles that exist", () => {
    for (const holders of Object.values(permissions)) {
      for (const role of holders) expect(roles).toContain(role);
    }
  });
});
