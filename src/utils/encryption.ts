import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";

function getSecretKey(): Buffer {
  const secret = process.env.LLM_KEY_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "LLM_KEY_SECRET (at least 32 characters) is not defined in environment variables."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

// The owner's id is part of the encryption, so a key copied to another user can't be opened.
export function encryptText(text: string, ownerId: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getSecretKey(), iv);
  cipher.setAAD(Buffer.from(ownerId));

  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString("base64"))
    .join(".");
}

export function decryptText(value: string, ownerId: string): string {
  const [iv, authTag, encrypted] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64"));

  const decipher = crypto.createDecipheriv(ALGORITHM, getSecretKey(), iv, {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(ownerId));
  decipher.setAuthTag(authTag);

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8"
  );
}
