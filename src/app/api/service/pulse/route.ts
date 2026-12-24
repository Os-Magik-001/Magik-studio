import type { NextRequest } from "next/server";
import { serviceViewer } from "@/lib/service/data";

// A client who wants a call, or whose call nobody took, since this person last asked: the
// banner over every window (@/components/call-pulse).
export async function POST(request: NextRequest) {
  const { viewer, db } = await serviceViewer();
  const body = (await request.json().catch(() => null)) as { since?: string } | null;
  const asked = Date.parse(body?.since ?? "");
  // At most the last hour: an older one is in the list already.
  const since = new Date(Math.max(Number.isFinite(asked) ? asked : Date.now(), Date.now() - 3_600_000)).toISOString();
  const now = new Date().toISOString();
  const { data: told } = await db.from("notifications").select("id, title, body, client_id").eq("user_id", viewer.id).in("kind", ["support_ask", "support_missed"]).is("read_at", null).gt("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return Response.json({ now, news: told && { id: told.id, title: told.title, body: told.body, clientId: told.client_id } });
}
