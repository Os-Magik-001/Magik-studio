import "server-only";
import { requireRole, type Viewer } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";

// Someone who places calls from the app: a manager or a seller in the CRM, the client service, and
// an editor with their clients. What they may hear of a call is checked call by call.
export async function caller(): Promise<{ viewer: Viewer; db: Db }> {
  const viewer = await requireRole("admin", "seller", "support", "editor");
  return { viewer, db: await agencyDb() };
}

// Who may play a recorded call and read what was said: a manager, every one; whoever made it,
// theirs; the client service, every call with a client; a seller, the calls people made to the
// studio's number.
export function mayHear(viewer: Pick<Viewer, "id" | "role">, call: { seller_id: string | null; client_id: string | null }) {
  if (viewer.role === "admin" || call.seller_id === viewer.id) return true;
  if (viewer.role === "support") return !!call.client_id;
  return viewer.role === "seller" && !call.seller_id;
}
