import { AppError } from "@paysplit/contracts";
import type { FaceReader } from "@paysplit/domain";

/** Luxand's "happy" score, 0 to 100, from which a face counts as smiling. */
const smileFrom = 60;
/**
 * Gap between the inner lips as a share of the mouth's width, from which the mouth counts as open. Luxand's inner lip
 * points are rough: a closed mouth measured 0.26, so this sits well above it.
 */
const mouthOpenFrom = 0.45;

type Point = { x: number; y: number };
type Emotions = { status?: string; faces?: { emotion?: { happy?: number } }[] };
type Landmarks = { status?: string; landmarks?: { mouth?: Record<string, Point | undefined> }[] };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function mouthGap(mouth: Record<string, Point | undefined> | undefined): number {
  const { top_inner: top, bottom_inner: bottom, left_corner: left, right_corner: right } = mouth ?? {};
  if (!top || !bottom || !left || !right) return 0;
  const width = distance(left, right);
  return width > 0 ? distance(top, bottom) / width : 0;
}

/**
 * Luxand.cloud reads each face check frame: how many faces, and whether the face is smiling or has its mouth open.
 *   POST /photo/emotions  { photo } → faces[].emotion.happy (0 to 100); status "failure" when there is no face
 *   POST /photo/landmarks { photo } → landmarks[].mouth points; an empty list when there is no face
 * That is two requests per frame. PaySplit does not store frames. `onMeasure` gets the numbers only, for tuning.
 */
export function createLuxandReader(opts: {
  token: string;
  fetch?: typeof fetch;
  onMeasure?: (m: { faceCount: number; happy: number; mouthGap: number }) => void;
}): FaceReader {
  const http = opts.fetch ?? fetch;
  const unavailable = () =>
    new AppError("SERVICE_UNAVAILABLE", {
      message: "Face checks are unavailable. Please try again shortly.",
    });

  async function call<T>(path: string, photo: Blob): Promise<T> {
    const form = new FormData();
    form.append("photo", photo, "frame.jpg");
    const res = await http(`https://api.luxand.cloud/photo/${path}`, {
      method: "POST",
      headers: { token: opts.token },
      body: form,
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {
      throw unavailable();
    });
    const body = (await res.json().catch(() => null)) as T | null;
    if (!res.ok || !body) throw unavailable();
    return body;
  }

  return {
    name: "luxand",
    async read(imageBase64) {
      const photo = new Blob([new Uint8Array(Buffer.from(imageBase64, "base64"))], { type: "image/jpeg" });
      const [emotions, landmarks] = await Promise.all([
        call<Emotions>("emotions", photo),
        call<Landmarks>("landmarks", photo),
      ]);
      const faces = emotions.faces ?? [];
      const marks = landmarks.landmarks ?? [];
      // A face must be found by both calls; if either sees more than one, there is more than one.
      const faceCount = faces.length && marks.length ? Math.max(faces.length, marks.length) : 0;
      const happy = faceCount === 1 ? (faces[0]?.emotion?.happy ?? 0) : 0;
      const gap = faceCount === 1 ? mouthGap(marks[0]?.mouth) : 0;
      opts.onMeasure?.({ faceCount, happy: Math.round(happy), mouthGap: Math.round(gap * 100) / 100 });
      return { faceCount, smiling: happy >= smileFrom, mouthOpen: gap >= mouthOpenFrom };
    },
  };
}
