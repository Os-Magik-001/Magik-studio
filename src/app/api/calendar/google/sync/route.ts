import { after } from "next/server";
import { pushEveryone } from "@/lib/google-calendar";

// Once a day (Vercel's timer, with CRON_SECRET): every Google Calendar copy brought up to date,
// for what changed without anyone opening the Calendar (a deadline, an invoice).
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(pushEveryone);
  return new Response(null, { status: 202 });
}
