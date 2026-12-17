import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

/**
 * Encrypts directory passwords at rest with AES-256-GCM. The key is derived
 * from DIRECTORY_SECRET_KEY, falling back to AUTH_SECRET. Changing that
 * secret makes stored passwords unreadable (admins can reset them on the
 * directory).
 */
function key() {
  const secret =
    process.env.DIRECTORY_SECRET_KEY ?? process.env.AUTH_SECRET ?? "";
  if (secret.length < 16)
    throw new Error("Set AUTH_SECRET or DIRECTORY_SECRET_KEY to store logins.");
  return Buffer.from(
    // "listmysaas" is the old brand name. Keep it: changing it changes the key.
    hkdfSync("sha256", secret, "listmysaas", "directory-accounts", 32),
  );
}

export function seal(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    body.toString("base64url"),
  ].join(".");
}

export function open(sealed: string) {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body)
    throw new Error("Unknown secret format.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/** A password directories accept: letters, digits and a symbol. */
export function newPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(18);
  let out = "";
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out.slice(0, 8) + "-" + out.slice(8) + "7a";
}
