import { AppError } from "@paysplit/contracts";
import type { IdentityRecord, KycMethod, LivenessReading, VerificationProvider } from "@paysplit/domain";

/**
 * Dojah identity checks. Sandbox base URL: https://sandbox.dojah.io (every ID returns the same test person, so names
 * are recorded but not enforced). Live: https://api.dojah.io.
 *   BVN lookup: GET /api/v1/kyc/bvn/full?bvn=   NIN lookup: GET /api/v1/kyc/nin?nin=
 *   Face match: POST /api/v1/kyc/{bvn|nin}/verify { bvn|nin, selfie_image } → entity.selfie_verification
 *   Liveness:   POST /api/v1/ml/liveness { image } → entity.liveness { liveness_check, liveness_probability }
 *               and entity.face { face_detected, multiface_detected, details.smile, details.mouth_open }
 * Images are base64 without the data-URL prefix.
 * An unknown number comes back as 400 or 404 with an error message; anything else unexpected is a provider outage.
 * Response bodies hold personal data and photos: nothing from them is logged.
 */
export function createDojahProvider(opts: {
  appId: string;
  secretKey: string;
  baseUrl: string;
  fetch?: typeof fetch;
}): VerificationProvider {
  const http = opts.fetch ?? fetch;
  const sandbox = opts.baseUrl.includes("sandbox");

  async function call(path: string, body?: unknown) {
    let res: Response;
    try {
      res = await http(opts.baseUrl + path, {
        method: body ? "POST" : "GET",
        headers: { AppId: opts.appId, Authorization: opts.secretKey, "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new AppError("SERVICE_UNAVAILABLE", {
        message: "Identity checks are unavailable. Please try again shortly.",
      });
    }
    const json = (await res.json().catch(() => ({}))) as { entity?: Record<string, unknown> };
    return { status: res.status, entity: json.entity };
  }

  const stripPrefix = (image: string) => image.replace(/^data:image\/[a-z]+;base64,/, "");
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  return {
    name: "dojah",
    enforcesNames: !sandbox,

    async lookup({ method, number }: { method: KycMethod; number: string }): Promise<IdentityRecord | null> {
      const { status, entity } = await call(
        method === "bvn" ? `/api/v1/kyc/bvn/full?bvn=${number}` : `/api/v1/kyc/nin?nin=${number}`,
      );
      if (status === 400 || status === 404) return null;
      if (status !== 200 || !entity) throw new AppError("SERVICE_UNAVAILABLE");
      return {
        firstName: text(entity.first_name) ?? "",
        lastName: text(entity.last_name) ?? "",
        middleName: text(entity.middle_name),
        dateOfBirth: text(entity.date_of_birth),
        phoneNumber: text(entity.phone_number1) ?? text(entity.phone_number),
      };
    },

    async checkLiveness(imageBase64): Promise<LivenessReading> {
      const { status, entity } = await call("/api/v1/ml/liveness", { image: stripPrefix(imageBase64) });
      if (status !== 200 || !entity) throw new AppError("SERVICE_UNAVAILABLE");
      const face = (entity.face ?? {}) as {
        face_detected?: unknown;
        multiface_detected?: unknown;
        details?: { smile?: { value?: unknown }; mouth_open?: { value?: unknown } };
      };
      const liveness = (entity.liveness ?? {}) as {
        liveness_check?: unknown;
        liveness_probability?: unknown;
      };
      return {
        faceDetected: face.face_detected === true,
        multipleFaces: face.multiface_detected === true,
        live: liveness.liveness_check === true,
        liveProbability:
          typeof liveness.liveness_probability === "number" ? liveness.liveness_probability : 0,
        smiling: face.details?.smile?.value === true,
        mouthOpen: face.details?.mouth_open?.value === true,
      };
    },

    async matchFace({ method, number, imageBase64 }) {
      const { status, entity } = await call(`/api/v1/kyc/${method}/verify`, {
        [method]: number,
        selfie_image: stripPrefix(imageBase64),
      });
      const result = entity?.selfie_verification as
        | { match?: unknown; confidence_value?: unknown }
        | undefined;
      if (status === 400 || status === 404) return { match: false, confidence: 0 };
      if (status !== 200 || !result) throw new AppError("SERVICE_UNAVAILABLE");
      return {
        match: result.match === true,
        confidence: typeof result.confidence_value === "number" ? result.confidence_value : 0,
      };
    },
  };
}
