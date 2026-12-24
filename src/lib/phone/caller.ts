import "server-only";
import { requireRole, type Viewer } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";

// Someone who places calls from the app: a manager or a seller in the CRM, and an editor with
// their clients in the client service. What they may see of a call is checked call by call: a
// manager hears every one, the others the ones they made.
export async function caller(): Promise<{ viewer: Viewer; db: Db }> {
  const viewer = await requireRole("admin", "seller", "editor");
  return { viewer, db: await agencyDb() };
}
