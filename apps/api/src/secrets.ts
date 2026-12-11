import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Field encryption for ID numbers (BVN, NIN) and authenticator keys. AES-256-GCM with a fresh IV per value; the key comes from
 * KYC_ENCRYPTION_KEY (32 bytes, base64) and never leaves the server. The hash is keyed too, so a stolen database
 * can't be matched against a list of known numbers.
 */
export type IdSecrets = {
  encrypt(plain: string): string;
  decrypt(sealed: string): string;
  hash(method: string, number: string): string;
};

export function createIdSecrets(base64Key: string): IdSecrets {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error("KYC_ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
  const hashKey = createHmac("sha256", key).update("paysplit:id-hash").digest();

  return {
    encrypt(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return [
        "v1",
        iv.toString("base64"),
        cipher.getAuthTag().toString("base64"),
        body.toString("base64"),
      ].join(":");
    },
    decrypt(sealed) {
      const [version, iv, tag, body] = sealed.split(":");
      if (version !== "v1" || !iv || !tag || !body) throw new Error("Unreadable encrypted value.");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
    },
    hash(method, number) {
      return createHmac("sha256", hashKey).update(`${method}:${number}`).digest("hex");
    },
  };
}
