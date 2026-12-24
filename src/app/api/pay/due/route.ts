import { after } from "next/server";
import { runPayments } from "@/lib/pay/charges";

// The payments' timer (vercel.json, every 15 minutes): the charges Stripe didn't answer about,
// then, from nine in the morning, the months charged automatically.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(() => runPayments().catch((e) => console.error("[pay] timer", e)));
  return new Response(null, { status: 202 });
}
