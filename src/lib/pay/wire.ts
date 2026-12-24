import { createHmac, timingSafeEqual } from "node:crypto";

// How a request to Stripe is written, and whether an event really comes from it.

export type Fields = { [key: string]: string | number | boolean | null | undefined | Fields | (string | Fields)[] };

// Stripe reads forms with the nesting in the names: metadata[invoice]=…, line_items[0][quantity]=…
export function flat(fields: Fields, prefix = ""): [string, string][] {
  return Object.entries(fields).flatMap(([key, value]): [string, string][] => {
    const name = prefix ? `${prefix}[${key}]` : key;
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) return value.flatMap((v, i) => (typeof v === "object" ? flat(v, `${name}[${i}]`) : [[`${name}[${i}]`, v] as [string, string]]));
    if (typeof value === "object") return flat(value, name);
    return [[name, String(value)]];
  });
}

export const signatureOf = (secret: string, at: number, body: string) => createHmac("sha256", secret).update(`${at}.${body}`).digest("hex");

// An event is Stripe's when one of its v1 signatures matches, and it was signed in the last five
// minutes (an old one can't be played again).
export function isSigned(secret: string, header: string | null, body: string, now = Date.now()) {
  const parts = (header ?? "").split(",").map((p) => p.trim().split("=", 2) as [string, string]);
  const at = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!Number.isFinite(at) || Math.abs(now / 1000 - at) > 300) return false;
  const good = Buffer.from(signatureOf(secret, at, body));
  return parts.some(([k, v]) => {
    const given = Buffer.from(v ?? "");
    return k === "v1" && given.length === good.length && timingSafeEqual(given, good);
  });
}
