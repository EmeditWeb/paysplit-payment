import { AppError } from "@paysplit/contracts";
import type { FaceReader } from "@paysplit/domain";

/** Face++'s "open" score for the mouth, 0 to 100, from which the mouth counts as open. */
const mouthOpenFrom = 50;
/** Face++ allows a free key only a few requests at a time, and answers this when it is busy. */
const busy = "CONCURRENCY_LIMIT_EXCEEDED";
const tries = 4;

type Detected = {
  error_message?: string;
  face_num?: number;
  faces?: {
    attributes?: {
      smile?: { value?: number; threshold?: number };
      mouthstatus?: { open?: number; close?: number };
    };
  }[];
};

/**
 * Face++ reads each face check frame in one request: how many faces, the smile, and whether the mouth is open.
 *   POST /facepp/v3/detect { api_key, api_secret, image_base64, return_attributes: "smiling,mouthstatus" }
 *     → face_num, faces[].attributes.smile { value, threshold }, faces[].attributes.mouthstatus { open, close, ... }
 * PaySplit does not store frames. `onMeasure` gets the numbers only, for tuning.
 */
export function createFaceppReader(opts: {
  apiKey: string;
  apiSecret: string;
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<void>;
  onMeasure?: (m: { faceCount: number; smile: number; mouthOpen: number }) => void;
}): FaceReader {
  const http = opts.fetch ?? fetch;
  const wait = opts.wait ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  const unavailable = () =>
    new AppError("SERVICE_UNAVAILABLE", {
      message: "Face checks are unavailable. Please try again shortly.",
    });

  async function detect(imageBase64: string): Promise<Detected> {
    for (let attempt = 1; ; attempt++) {
      const form = new FormData();
      form.append("api_key", opts.apiKey);
      form.append("api_secret", opts.apiSecret);
      form.append("image_base64", imageBase64);
      form.append("return_attributes", "smiling,mouthstatus");
      const res = await http("https://api-us.faceplusplus.com/facepp/v3/detect", {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(15_000),
      }).catch(() => {
        throw unavailable();
      });
      const body = (await res.json().catch(() => null)) as Detected | null;
      if (res.ok && body && !body.error_message) return body;
      if (body?.error_message?.startsWith(busy) && attempt < tries) {
        await wait(400 * attempt);
        continue;
      }
      throw unavailable();
    }
  }

  return {
    name: "facepp",
    async read(imageBase64) {
      const body = await detect(imageBase64);
      const faceCount = body.face_num ?? body.faces?.length ?? 0;
      if (faceCount !== 1) {
        opts.onMeasure?.({ faceCount, smile: 0, mouthOpen: 0 });
        return { faceCount, smiling: false, mouthOpen: false };
      }
      const { smile, mouthstatus } = body.faces?.[0]?.attributes ?? {};
      // A face without its readings is Face++ not doing its job, not a member failing: never pass or fail on a guess.
      if (smile?.value === undefined || smile.threshold === undefined || mouthstatus?.open === undefined)
        throw unavailable();
      opts.onMeasure?.({
        faceCount,
        smile: Math.round(smile.value),
        mouthOpen: Math.round(mouthstatus.open),
      });
      return {
        faceCount,
        smiling: smile.value >= smile.threshold,
        mouthOpen: mouthstatus.open >= mouthOpenFrom,
      };
    },
  };
}
