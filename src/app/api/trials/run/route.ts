import { after } from "next/server";
import { runTrials } from "@/lib/trials/run";

// The trial reels' timer (vercel.json, every 15 minutes): the ones whose hour has come go out,
// their numbers are read, and the automatic mode plans the week ahead.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(() => runTrials().catch((e) => console.error("[trials] timer", e)));
  return new Response(null, { status: 202 });
}
