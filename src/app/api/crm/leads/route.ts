import { after } from "next/server";
import { syncAllLeads } from "@/lib/crm/meta-leads";

// The new leads of every studio's Meta ads, read on a timer (vercel.json, every 15 minutes) so
// they reach the call list even when nobody has Magik OS open. While someone does, their own
// screen asks every two minutes (/api/crm/pulse).
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(() => syncAllLeads({ olderThan: 5 * 60_000 }).catch((e) => console.error("[crm] meta leads timer", e)));
  return new Response(null, { status: 202 });
}
