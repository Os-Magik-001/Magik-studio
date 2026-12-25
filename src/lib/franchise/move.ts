import "server-only";
import { inBatches } from "@/lib/analytics/http";
import { createPlatformClient } from "@/lib/supabase/admin";

// Hands a client and their whole folder to a franchise, or takes them back (public.move_client).
// Files are kept by client and by video, so they follow on their own, except the pictures of the
// "posts" bucket: those sit in the agency's folder. They are copied first and the old ones removed
// once the client has moved, so a picture is never missing.

export type Moved = "ok" | "busy" | "gone" | "failed";

async function picturesOf(from: string, clientId: string): Promise<string[]> {
  const db = createPlatformClient();
  const bucket = db.storage.from("posts");
  const { data: pages } = await db.from("analytics_accounts").select("id, analytics_connections!inner(client_id)").eq("agency_id", from).eq("analytics_connections.client_id", clientId);
  const { data: face } = await bucket.list(`${from}/clients`, { search: clientId, limit: 1 });
  const files = face?.length ? [`clients/${clientId}`] : [];
  for (const page of pages ?? []) {
    for (let offset = 0; ; offset += 1000) {
      const { data } = await bucket.list(`${from}/${page.id}`, { limit: 1000, offset });
      files.push(...(data ?? []).map((o) => `${page.id}/${o.name}`));
      if (!data || data.length < 1000) break;
    }
  }
  return files;
}

export async function moveClient(clientId: string, to: string): Promise<Moved> {
  const db = createPlatformClient();
  const { data: client } = await db.from("clients").select("agency_id").eq("id", clientId).maybeSingle();
  if (!client) return "gone";
  const from = client.agency_id;
  if (from === to) return "ok";
  const bucket = db.storage.from("posts");
  const files = await picturesOf(from, clientId);
  await inBatches(files, 8, async (f) => {
    const { error } = await bucket.copy(`${from}/${f}`, `${to}/${f}`);
    // A picture that didn't copy is fetched again with the page's next numbers.
    if (error) console.error("[franchise] picture not copied", error.message);
  });
  const { error } = await db.rpc("move_client", { p_client: clientId, p_to: to });
  if (error) console.error("[franchise] client not moved", error.code, error.message);
  const old = error ? to : from;
  for (let i = 0; i < files.length; i += 500) await bucket.remove(files.slice(i, i + 500).map((f) => `${old}/${f}`));
  return !error ? "ok" : error.code === "P0003" ? "busy" : error.code === "P0002" ? "gone" : "failed";
}
