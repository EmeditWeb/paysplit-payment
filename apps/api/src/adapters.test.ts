import { beforeEach, describe, expect, it, vi } from "vitest";

const clerk = vi.hoisted(() => ({ verifyToken: vi.fn(), getUser: vi.fn() }));
vi.mock("@clerk/backend", () => ({
  verifyToken: clerk.verifyToken,
  createClerkClient: () => ({ users: { getUser: clerk.getUser } }),
}));

import { ClerkAPIResponseError, TokenVerificationError } from "@clerk/backend/errors";
import { createServices } from "./adapters.js";

const services = createServices({ clerkSecretKey: "sk_test_x", db: {} } as never);
const refused = (reason: string) => new TokenVerificationError({ message: "no", reason });
const answered = (status: number) => new ClerkAPIResponseError("no", { data: [], status });

describe("checking who is signed in", () => {
  beforeEach(() => vi.resetAllMocks());

  it("gives the member behind a good token", async () => {
    clerk.verifyToken.mockResolvedValue({ sub: "user_1", sid: "sess_1", fva: [3, -1] });
    expect(await services.verifySession("t")).toEqual({
      id: "sess_1",
      userId: "user_1",
      passwordMinutesAgo: 3,
    });
    clerk.verifyToken.mockResolvedValue({ sub: "user_1", sid: "sess_1", fva: [-1, -1] });
    expect(await services.verifySession("t")).toMatchObject({ passwordMinutesAgo: null });
  });

  it.each(["token-expired", "token-invalid-signature", "token-invalid-authorized-parties"])(
    "treats %s as signed out",
    async (reason) => {
      clerk.verifyToken.mockRejectedValue(refused(reason));
      expect(await services.verifySession("t")).toBeNull();
    },
  );

  it("never lets anyone in when Clerk can't be reached, and says to try again", async () => {
    const down = { code: "SERVICE_UNAVAILABLE" };
    for (const err of [refused("jwk-remote-failed-to-load"), new TypeError("fetch failed")]) {
      clerk.verifyToken.mockRejectedValue(err);
      await expect(services.verifySession("t")).rejects.toMatchObject({ ...down, cause: err });
    }
    clerk.getUser.mockRejectedValue(answered(429));
    await expect(services.getMember("user_1")).rejects.toMatchObject(down);
  });

  it("treats a deleted member as signed out", async () => {
    clerk.getUser.mockRejectedValue(answered(404));
    expect(await services.getMember("user_1")).toBeNull();
  });
});
