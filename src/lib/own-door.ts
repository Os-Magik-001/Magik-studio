import "server-only";
import { addressOf } from "@/lib/franchise/address";
import { MAGIK } from "@/lib/brand";
import { createPlatformClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// The first agency answers at every address no other one has, so its row may name none.
const FIRST_ADDRESS = "magik-studio.vercel.app";

// The address of the studio the signed-in person belongs to, when they knock at another one's: a
// client handed to a franchise often comes back by the old address. Null when nobody is signed in.
export async function ownDoor(): Promise<string | null> {
  const { data: claims } = await (await createClient()).auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return null;
  const db = createPlatformClient();
  const { data: person } = await db.from("profiles").select("agency_id").eq("id", id).maybeSingle();
  const { data: studio } = person ? await db.from("agencies").select("slug, domains").eq("id", person.agency_id).maybeSingle() : { data: null };
  const domain = studio?.domains[0] ?? (studio?.slug === MAGIK.slug ? FIRST_ADDRESS : null);
  return domain ? `${await addressOf(domain)}/login` : null;
}
