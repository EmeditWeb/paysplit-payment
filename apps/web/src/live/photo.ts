import { avatarLimits } from "@paysplit/contracts";

const maxSide = 1024;

/**
 * First pass of compression, in the browser: phone photos are often 3 to 8 MB, which is slow on mobile data and
 * over the API's 4 MB limit. Scaling to 1024px and re-encoding usually lands well under 300 KB. The API then
 * makes the final 512px WebP.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  // Not decodable here (e.g. HEIC outside Safari): send as is and let the API accept or refuse it.
  if (!bitmap) return file;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  // Safari cannot encode WebP from a canvas and silently returns PNG, so fall back to JPEG there.
  const webp = await encode("image/webp");
  const shrunk = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
  return shrunk && shrunk.size < file.size ? shrunk : file;
}

/** Sends the photo to the API. Throws an Error whose message is safe to show the member. */
export async function uploadPhoto(file: File, token: string): Promise<void> {
  const photo = await shrinkPhoto(file);
  if (photo.size > avatarLimits.maxUploadBytes)
    throw new Error("That photo is too large. Try one under 4 MB.");
  const form = new FormData();
  form.set("file", photo, "photo");
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/me/avatar`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? "We couldn't save your photo. Please try again.");
  }
}
