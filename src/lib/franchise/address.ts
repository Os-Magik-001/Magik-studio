import "server-only";
import { createHash } from "node:crypto";
import { siteOrigin } from "@/lib/invites";

// Whether a web address already answers as a given franchise: it is asked with a random word, and
// only an address that opens this franchise gives the right answer back (/api/franchises/hello).

export const HELLO = /^[a-f0-9]{16,64}$/;
export const answerTo = (agencyId: string, word: string) => createHash("sha256").update(`${agencyId}:${word}`).digest("hex");

// The address's full form, on the same kind of server as this one ("https://studio.example.com").
export async function addressOf(domain: string) {
  const here = new URL(await siteOrigin());
  const local = here.protocol === "http:";
  return `${here.protocol}//${domain}${local && here.port ? `:${here.port}` : ""}`;
}

export async function answers(domain: string, agencyId: string): Promise<boolean> {
  const word = createHash("sha256").update(crypto.randomUUID()).digest("hex").slice(0, 32);
  try {
    const res = await fetch(`${await addressOf(domain)}/api/franchises/hello?word=${word}`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return false;
    const { answer } = (await res.json()) as { answer?: unknown };
    return answer === answerTo(agencyId, word);
  } catch {
    return false;
  }
}
