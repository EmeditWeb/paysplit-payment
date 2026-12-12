import { describe, expect, it, vi } from "vitest";
import { createFaceppReader } from "./facepp.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const face = (smile: number, open: number) => ({
  attributes: { smile: { value: smile, threshold: 50 }, mouthstatus: { open, close: 100 - open } },
});
const reader = (...answers: Response[]) => {
  const http = vi.fn(
    async (_url: string | URL | Request, _init?: RequestInit) => answers.shift() ?? json({}, 500),
  );
  const onMeasure = vi.fn();
  const r = createFaceppReader({ apiKey: "k", apiSecret: "s", fetch: http, wait: async () => {}, onMeasure });
  return { r, http, onMeasure };
};

describe("Face++ face reader", () => {
  it("reads a smile and an open mouth from one request", async () => {
    const { r, http, onMeasure } = reader(json({ face_num: 1, faces: [face(90, 80)] }));
    expect(await r.read("aGk=")).toEqual({ faceCount: 1, smiling: true, mouthOpen: true });
    expect(http).toHaveBeenCalledTimes(1);
    expect(String(http.mock.calls[0]?.[0])).toBe("https://api-us.faceplusplus.com/facepp/v3/detect");
    const form = http.mock.calls[0]?.[1]?.body as FormData;
    expect(form.get("return_attributes")).toBe("smiling,mouthstatus");
    expect(onMeasure).toHaveBeenCalledWith({ faceCount: 1, smile: 90, mouthOpen: 80 });
  });

  it("reads a neutral face as neither smiling nor open", async () => {
    const { r } = reader(json({ face_num: 1, faces: [face(10, 5)] }));
    expect(await r.read("aGk=")).toEqual({ faceCount: 1, smiling: false, mouthOpen: false });
  });

  it("reports no face and more than one face", async () => {
    expect(await reader(json({ face_num: 0, faces: [] })).r.read("aGk=")).toMatchObject({ faceCount: 0 });
    expect(
      await reader(json({ face_num: 2, faces: [face(90, 0), face(0, 0)] })).r.read("aGk="),
    ).toMatchObject({
      faceCount: 2,
      smiling: false,
    });
  });

  it("waits and tries again when the free key is busy", async () => {
    const { r, http } = reader(
      json({ error_message: "CONCURRENCY_LIMIT_EXCEEDED" }, 403),
      json({ face_num: 1, faces: [face(90, 0)] }),
    );
    expect(await r.read("aGk=")).toMatchObject({ smiling: true });
    expect(http).toHaveBeenCalledTimes(2);
  });

  it("says the service is unavailable rather than guessing", async () => {
    await expect(
      reader(json({ error_message: "AUTHENTICATION_ERROR" }, 401)).r.read("aGk="),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    await expect(
      reader(json({ face_num: 1, faces: [{ attributes: {} }] })).r.read("aGk="),
    ).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
    const busy = () => json({ error_message: "CONCURRENCY_LIMIT_EXCEEDED" }, 403);
    await expect(reader(busy(), busy(), busy(), busy()).r.read("aGk=")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });
});
