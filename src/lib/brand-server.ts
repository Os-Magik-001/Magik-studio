import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import { createPlatformClient } from "@/lib/supabase/admin";
import { MAGIK, brandFrom, isUnder, type Brand } from "@/lib/brand";

// Which agency a request is for: the one whose record lists the address the person came in by
// (agencies.domains). An address no agency claims is the first agency's, Magik. The agency
// decides the brand a person sees and the rows the server may touch (@/lib/supabase/agency).

// `franchise`: it is one of the first agency's franchises, and where it stands. `paused`: its access
// is on hold, nobody gets in.
export type Agency = { id: string; slug: string; name: string; brand: Brand; franchise: "setup" | "active" | "ended" | null; paused: boolean };

// A second brand to look at the app in, without a second agency. Development only: the rows
// are still the first agency's.
const PREVIEW: Brand = brandFrom({
  slug: "northlight",
  name: "Northlight",
  brand: { studio: "Northlight Studio", accent: "#4f8cff" },
});

// Remembered for a while; a failed lookup throws, so it is never remembered: an address whose
// studio couldn't be read is not an address nobody claims.
async function findAgency(host: string): Promise<Agency> {
  "use cache";
  cacheLife("hours");
  cacheTag("brand");
  const db = createPlatformClient();
  const pick = "id, slug, name, brand, paused_at, franchises(status)";
  const { data: mine, error: unread } = host ? await db.from("agencies").select(pick).contains("domains", [host]).limit(1).maybeSingle() : { data: null, error: null };
  if (unread) throw new Error(unread.message);
  const { data, error } = mine ? { data: mine, error: null } : await db.from("agencies").select(pick).eq("slug", MAGIK.slug).maybeSingle();
  if (!data) throw new Error(error?.message ?? "No agency.");
  const { data: house, error: houseless } = isUnder(data) ? await db.from("agencies").select("slug, name, brand").eq("slug", MAGIK.slug).maybeSingle() : { data: null, error: null };
  if (houseless) throw new Error(houseless.message);
  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    brand: brandFrom(data, house ? brandFrom(house) : undefined),
    franchise: (data.franchises?.status as Agency["franchise"]) ?? null,
    paused: !!data.paused_at,
  };
}

// While the database doesn't answer, an address keeps the studio it had.
const known = new Map<string, Agency>();
const agencyForHost = (host: string) =>
  findAgency(host).then(
    (agency) => {
      if (known.size > 200) known.clear();
      known.set(host, agency);
      return agency;
    },
    () => known.get(host) ?? null,
  );

const requestHost = async () => {
  const h = await headers();
  return (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
};

// The agency of this request. Without one the app can't tell whose rows to read, so it stops.
export const getAgency = cache(async (): Promise<Agency> => {
  const agency = await agencyForHost(await requestHost());
  if (!agency) throw new Error("No agency for this address.");
  return agency;
});

export const getBrand = cache(async (): Promise<Brand> => {
  if (process.env.NODE_ENV !== "production" && process.env.BRAND_PREVIEW === "1") return PREVIEW;
  return (await agencyForHost(await requestHost()))?.brand ?? MAGIK;
});

// A page of an app the studio has turned off answers "not found", whoever asks.
export async function requireApp(id: string) {
  if ((await getBrand()).hiddenApps.includes(id)) notFound();
}
