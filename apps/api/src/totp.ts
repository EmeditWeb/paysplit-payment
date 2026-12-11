import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Time-based one-time passwords (RFC 6238) with the settings every authenticator app expects: SHA-1, 6 digits, a new
 * code every 30 seconds.
 */
const stepSeconds = 30;
const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const stepAt = (time: Date) => Math.floor(time.getTime() / 1000 / stepSeconds);

/** 160 random bits in base32, the size the standard recommends. */
export const newSecret = () => Array.from(randomBytes(32), (byte) => base32[byte % 32]).join("");

function decode(secret: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const letter of secret) {
    value = (value << 5) | base32.indexOf(letter);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
    value &= 0xfff;
  }
  return Buffer.from(bytes);
}

export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decode(secret)).update(counter).digest();
  const offset = (digest[19] as number) & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The step a code belongs to, or null. One step either side is allowed, for a phone whose clock is a little off. */
export function matchStep(secret: string, code: string, time: Date): number | null {
  const now = stepAt(time);
  const given = Buffer.from(code);
  let found: number | null = null;
  for (const step of [now - 1, now, now + 1]) {
    const expected = Buffer.from(codeAt(secret, step));
    if (given.length === expected.length && timingSafeEqual(given, expected)) found = step;
  }
  return found;
}

/**
 * What the QR code holds. The app shows the account under "PaySplit". SHA-1, 6 digits and 30 seconds are what apps
 * assume, so they are left out: a shorter text makes a QR code that is easier to scan.
 */
export const setupUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`PaySplit:${email}`)}?secret=${secret}&issuer=PaySplit`;

/** No 0, O, 1, I or L, so a code written on paper can't be misread. */
const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const group = () => Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join("");
export const newBackupCodes = () => Array.from({ length: 8 }, () => `${group()}-${group()}`);
/** Typed codes may come back in lower case, or with other spacing. */
export const tidyBackupCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
