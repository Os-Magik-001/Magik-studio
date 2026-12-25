import "server-only";
import { tell, type Words } from "@/lib/notify";
import { createPlatformClient } from "@/lib/supabase/admin";
import { scopedClient } from "@/lib/supabase/agency";

// News between the first studio and a franchise. Each side's notifications live in its own agency.

export type FranchiseNews = "franchise_client" | "franchise_taken" | "franchise_launched" | "franchise_statement" | "franchise_late" | "franchise_received" | "franchise_share";
export type HouseNews = "franchises_account" | "franchises_signed" | "franchises_ready" | "franchises_statement" | "franchises_sent";

const PEOPLE = "id, agency_id, preferences, paused_at";

// To the managers of one franchise.
export async function tellFranchise(agencyId: string, kind: FranchiseNews, words: Words, clientId: string | null = null) {
  const db = scopedClient(agencyId);
  const { data } = await db.from("profiles").select(PEOPLE).eq("role", "admin");
  await tell(db, data, { kind, client_id: clientId }, words);
}

// To whoever runs the franchises.
export async function tellHouse(kind: HouseNews, words: Words) {
  const { data } = await createPlatformClient().from("profiles").select(PEOPLE).eq("platform_admin", true);
  if (data?.length) await tell(scopedClient(data[0].agency_id), data, { kind, client_id: null }, words);
}
