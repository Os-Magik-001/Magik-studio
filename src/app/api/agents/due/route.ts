import { after } from "next/server";
import { wakeWorkers } from "@/lib/production";

// The agents' timer (vercel.json, every 15 minutes): work left waiting, or left behind by a worker
// that stopped, starts again even when nobody has the page open.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(() => wakeWorkers().catch((e) => console.error("[agents] timer", e)));
  return new Response(null, { status: 202 });
}
