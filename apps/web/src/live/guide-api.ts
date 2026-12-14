import type { GuideName } from "@/screens/guide-steps";
import { call, json } from "./api";

const mockEnabled =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PAYSPLIT_MOCK_GUIDES === "1";

async function mock(method: "GET" | "PUT" | "DELETE", guide?: GuideName) {
  const response = await fetch(
    "/api/dev/guides",
    guide ? json(method, guide) : { method, cache: "no-store" },
  );
  if (!response.ok) throw new Error("Could not reach the local guide store.");
  return response;
}

export const guideApi = {
  async read(token: string | null) {
    const member = mockEnabled
      ? await (await mock("GET")).json()
      : await call<{ guidesSeen?: unknown } | null>(token, "/v1/me", { cache: "no-store" });
    const seen: unknown = member?.guidesSeen;
    return Array.isArray(seen) && seen.every((name): name is string => typeof name === "string")
      ? seen
      : null;
  },
  async mark(token: string | null, guide: GuideName) {
    if (mockEnabled) await mock("PUT", guide);
    else await call(token, `/v1/me/guides/${guide}`, { method: "PUT" });
  },
  async clear(token: string | null) {
    if (mockEnabled) await mock("DELETE");
    else await call(token, "/v1/me/guides", { method: "DELETE" });
  },
};
