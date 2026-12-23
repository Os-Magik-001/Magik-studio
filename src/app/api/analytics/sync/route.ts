import { after } from "next/server";
import { validWorkerToken } from "@/lib/production";
import { callSync } from "@/lib/analytics/connect";
import { syncDue, syncScope } from "@/lib/analytics/sync";
import { syncAllLeads } from "@/lib/crm/meta-leads";
import { refreshClientPictures } from "@/lib/client-pictures";

// Reads the pages' numbers in the background (@/lib/analytics/sync). The app calls it for one
// client's pages (POST, with its own signed token); Vercel calls it once a day for everyone
// (GET, with CRON_SECRET), which also reads the new leads of the CRM's Meta lead ads
// and looks up the clients' profile pictures again. Each call answers at once and works afterwards; the daily round hands
// over to a fresh call while pages are left, so it never runs into a function's time limit.
export const maxDuration = 300;

const ROUND_MS = 200_000;
const UUID = /^[0-9a-f-]{36}$/i;

const round = (origin: string) => async () => {
  if (await syncDue(ROUND_MS)) await callSync(origin);
};

export async function POST(request: Request) {
  if (!validWorkerToken(request.headers.get("x-magik-worker"))) return new Response("Forbidden", { status: 403 });
  const origin = new URL(request.url).origin;
  const body = (await request.json().catch(() => null)) as { agency?: string; client?: string | null; olderThan?: number } | null;
  if (body?.agency && UUID.test(body.agency)) {
    const { agency, client } = body;
    after(async () => {
      await syncScope(agency, client && UUID.test(client) ? client : null, Number(body.olderThan) || 0);
    });
  } else {
    after(round(origin));
  }
  return new Response(null, { status: 202 });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(round(new URL(request.url).origin));
  // The leads of the studios' Meta lead ads, and what the ads cost.
  after(() => syncAllLeads().catch((e) => console.error("[crm] meta leads round", e)));
  after(() => refreshClientPictures().catch((e) => console.error("[pictures] round", e)));
  return new Response(null, { status: 202 });
}
