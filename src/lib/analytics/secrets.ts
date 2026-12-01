import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

// The keys Meta and Google hand over when someone connects their pages are stored encrypted
// (AES-256-GCM): a copy of the database alone can't use them. The encryption key comes from
// ANALYTICS_SECRET when it is set, otherwise from the server's own database key, so nothing more
// has to be configured. Changing that key makes the stored ones unreadable: people connect again.

const master = () => process.env.ANALYTICS_SECRET || process.env.SUPABASE_SECRET_KEY || "";
const derive = (purpose: string) => Buffer.from(hkdfSync("sha256", master(), "analytics", purpose, 32));

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive("keys"), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function unseal<T>(sealed: string | null | undefined): T | null {
  if (!sealed) return null;
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", derive("keys"), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

// The "state" that goes to the provider and comes back with the answer: signed, so the app
// knows it wrote it, and short-lived.
export function signState(payload: Record<string, unknown>, seconds = 900): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + seconds })).toString("base64url");
  return `${body}.${createHmac("sha256", derive("state")).update(body).digest("base64url")}`;
}

export function readState<T>(state: string | null | undefined): T | null {
  if (!state) return null;
  const [body, signature] = state.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(createHmac("sha256", derive("state")).update(body).digest("base64url"));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp?: number };
    return typeof payload.exp === "number" && payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}
