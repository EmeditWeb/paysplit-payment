import { createHash } from "node:crypto";
import { AppError, avatarLimits } from "@paysplit/contracts";
import sharp from "sharp";

// sharp reports AVIF as "heif". HEIC itself is not decodable by the prebuilt sharp, so it is rejected.
const readable = new Set(["jpeg", "png", "webp", "heif"]);

/**
 * Turns any reasonable photo into a small square WebP: EXIF rotation applied, metadata (including GPS) stripped,
 * 512x512, quality 80. A 3 MB phone photo usually ends up around 20 to 40 KB.
 */
export async function compressAvatar(input: Buffer) {
  const image = sharp(input, { limitInputPixels: 50_000_000, failOn: "error" });
  const meta = await image.metadata().catch(() => null);
  if (!meta?.format || !readable.has(meta.format)) throw new AppError("UNSUPPORTED_MEDIA_TYPE");
  const { data, info } = await image
    .rotate()
    .resize(avatarLimits.size, avatarLimits.size, { fit: "cover" })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return {
    data,
    width: info.width,
    height: info.height,
    bytes: info.size,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}

const frameReadable = new Set(["jpeg", "png", "webp"]);

/**
 * A live camera frame for the face check: EXIF rotation applied, metadata stripped, at most 720px, JPEG (the format
 * the identity provider expects). Returned as base64. Frames are checked and dropped: they are never stored.
 */
export async function normalizeFrame(input: Buffer): Promise<string> {
  const image = sharp(input, { limitInputPixels: 30_000_000, failOn: "error" });
  const meta = await image.metadata().catch(() => null);
  if (!meta?.format || !frameReadable.has(meta.format)) throw new AppError("UNSUPPORTED_MEDIA_TYPE");
  const data = await image
    .rotate()
    .resize(720, 720, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return data.toString("base64");
}
