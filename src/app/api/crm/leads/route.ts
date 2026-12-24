import { after } from "next/server";
import { syncAllLeads } from "@/lib/crm/meta-leads";
import { runTextAgents } from "@/lib/crm/text-agent-run";
import { siteOrigin } from "@/lib/invites";
import { keepMissingCopies } from "@/lib/phone/copies";

// The new leads of every studio's Meta ads, read on a timer (vercel.json, every 15 minutes) so
// they reach the call list even when nobody has Magik OS open. While someone does, their own
// screen asks every two minutes (/api/crm/pulse). Then the text agents write to who is due, and
// the recorded calls not copied yet are.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  const origin = await siteOrigin();
  after(async () => {
    await syncAllLeads({ olderThan: 5 * 60_000 }).catch((e) => console.error("[crm] meta leads timer", e));
    await runTextAgents(origin).catch((e) => console.error("[text agent] timer", e));
    await keepMissingCopies().catch((e) => console.error("[calls] copies timer", e));
  });
  return new Response(null, { status: 202 });
}
