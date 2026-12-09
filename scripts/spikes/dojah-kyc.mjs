// M0 spike: Dojah sandbox identity checks (BVN and NIN lookups) that back the KYC flow.
// Run: pnpm exec dotenvx run -q -f .env -- node scripts/spikes/dojah-kyc.mjs
// Uses Dojah's published sandbox test numbers. Prints only which fields came back, never personal data.
const base = "https://sandbox.dojah.io";
const headers = { AppId: process.env.DOJAH_APP_ID ?? "", Authorization: process.env.DOJAH_SECRET_KEY ?? "" };

async function dojah(path) {
  const res = await fetch(base + path, { headers, signal: AbortSignal.timeout(15_000) });
  const body = await res.json().catch(() => ({}));
  const fields = Object.keys(body.entity ?? {});
  return `${res.status} ${body.error ?? ""} fields: ${fields.slice(0, 12).join(", ")}${fields.length > 12 ? " …" : ""}`;
}

console.log("BVN basic   :", await dojah("/api/v1/kyc/bvn?bvn=22222222222"));
console.log("BVN full    :", await dojah("/api/v1/kyc/bvn/full?bvn=22222222222"));
console.log("NIN         :", await dojah("/api/v1/kyc/nin?nin=70123456789"));
console.log("BVN validate:", await dojah("/api/v1/kyc/bvn?bvn=22222222222&first_name=John&last_name=Doe"));

// Selfie match against the BVN photo (the liveness step). The sandbox does not run real face matching,
// so a 1x1 placeholder JPEG only proves the endpoint, request shape and response fields.
const placeholderJpeg =
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";
const res = await fetch(`${base}/api/v1/kyc/bvn/verify`, {
  method: "POST",
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify({ bvn: "22222222222", selfie_image: placeholderJpeg }),
  signal: AbortSignal.timeout(20_000),
});
const body = await res.json().catch(() => ({}));
const sv = body.entity?.selfie_verification;
console.log(
  "Selfie match:",
  res.status,
  body.error ?? "",
  sv
    ? `match=${sv.match} confidence=${sv.confidence_value}`
    : `fields: ${Object.keys(body.entity ?? {}).join(", ")}`,
);
