import { describe, expect, it, vi } from "vitest";
import { createLuxandReader } from "./luxand.js";

const face = (happy: number) => ({ dominant_emotion: "neutral", emotion: { happy, neutral: 100 - happy } });
/** A mouth 100 wide whose inner lips are `gap` apart. */
const marks = (gap: number) => ({
  mouth: {
    left_corner: { x: 200, y: 200 },
    right_corner: { x: 100, y: 200 },
    top_inner: { x: 150, y: 200 },
    bottom_inner: { x: 150, y: 200 + gap },
  },
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const reader = (emotions: unknown, landmarks: unknown, status = 200) => {
  const http = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
    json(String(url).endsWith("/emotions") ? emotions : landmarks, status),
  );
  const onMeasure = vi.fn();
  return { r: createLuxandReader({ token: "t", fetch: http, onMeasure }), http, onMeasure };
};
const ok = (faces: unknown[], landmarks: unknown[]) =>
  reader({ status: "success", faces }, { status: "success", landmarks });

describe("Luxand face reader", () => {
  it("sends the frame to both endpoints with the token", async () => {
    const { r, http } = ok([face(0)], [marks(20)]);
    await r.read(Buffer.from("jpeg").toString("base64"));
    expect(http.mock.calls.map((c) => c[0])).toEqual([
      "https://api.luxand.cloud/photo/emotions",
      "https://api.luxand.cloud/photo/landmarks",
    ]);
    const init = http.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ token: "t" });
    const photo = (init?.body as FormData | undefined)?.get("photo") as File | undefined;
    expect(await photo?.text()).toBe("jpeg");
  });

  it("reads a closed mouth as neutral, even with Luxand's rough lip points", async () => {
    const { r, onMeasure } = ok([face(0)], [marks(26)]);
    expect(await r.read("")).toEqual({ faceCount: 1, smiling: false, mouthOpen: false });
    expect(onMeasure).toHaveBeenCalledWith({ faceCount: 1, happy: 0, mouthGap: 0.26 });
  });

  it("reads a smile and an open mouth", async () => {
    expect(await ok([face(95)], [marks(26)]).r.read("")).toMatchObject({ smiling: true, mouthOpen: false });
    expect(await ok([face(2)], [marks(70)]).r.read("")).toMatchObject({ smiling: false, mouthOpen: true });
    expect(await ok([face(40)], [marks(26)]).r.read("")).toMatchObject({ smiling: false });
  });

  it("reports no face and several faces, without an expression", async () => {
    const none = reader({ status: "failure", message: "x" }, { status: "success", landmarks: [] });
    expect(await none.r.read("")).toEqual({ faceCount: 0, smiling: false, mouthOpen: false });
    const two = ok([face(99), face(99)], [marks(70), marks(70)]);
    expect(await two.r.read("")).toEqual({ faceCount: 2, smiling: false, mouthOpen: false });
  });

  it("turns a refused token or a network failure into a safe error", async () => {
    await expect(reader({}, {}, 401).r.read("")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    const down = createLuxandReader({
      token: "t",
      fetch: async () => {
        throw new Error("down");
      },
    });
    await expect(down.read("")).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});
