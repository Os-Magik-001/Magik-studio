import { after, type NextRequest } from "next/server";
import { crmViewer } from "@/lib/crm/data";
import { syncLeads } from "@/lib/crm/meta-leads";
import { runTextAgent } from "@/lib/crm/text-agent-run";
import { fullName } from "@/lib/crm/types";
import { siteOrigin } from "@/lib/invites";

// The new leads of the studio's Meta ads, asked for by every open Magik OS of its managers and
// sellers (@/components/call-pulse): the Pages not read in the last two minutes are read,
// this person hears of the leads that came in since they last asked, then the text agent writes to
// who is due. A plain request, not a
// server action: those wait for one another, and saving a call must never wait for Meta.
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const { viewer, db } = await crmViewer();
  const body = (await request.json().catch(() => null)) as { since?: string } | null;
  const asked = Date.parse(body?.since ?? "");
  // At most the last hour: an older one is in the call list already.
  const since = new Date(Math.max(Number.isFinite(asked) ? asked : Date.now(), Date.now() - 3_600_000)).toISOString();
  const now = new Date().toISOString();
  await syncLeads(viewer.agencyId, { olderThan: 2 * 60_000 }).catch((e) => console.error("[crm] meta leads pulse", e));
  const [origin, { data: agent }] = await Promise.all([siteOrigin(), db.from("text_agents").select("active").maybeSingle()]);
  if (agent?.active) after(() => runTextAgent(viewer.agencyId, origin).catch((e) => console.error("[text agent] pulse", e)));
  const { data: told } = await db.from("notifications").select("title, body").eq("user_id", viewer.id).eq("kind", "crm_meta_lead").is("read_at", null).gt("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!told) return Response.json({ now, lead: null });
  const { data: newest } = await db.from("meta_leads").select("lead_id, leads(first_name, last_name)").order("created_at", { ascending: false }).limit(1).maybeSingle();
  // The person's name, when the notice is about one person: it leads the banner.
  const name = newest?.leads ? fullName(newest.leads) : null;
  return Response.json({ now, lead: { title: told.title, body: told.body, id: newest?.lead_id ?? null, name: name && told.title.endsWith(name) ? name : null } });
}
