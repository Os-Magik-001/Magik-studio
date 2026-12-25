import { after } from "next/server";
import { closeMonths, remindLate } from "@/lib/franchise/close";

// The franchises' timer (vercel.json, every morning): the months that ended get their statements,
// and a statement due yesterday is recalled.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  after(async () => {
    await closeMonths().catch((e) => console.error("[franchise] months", e));
    await remindLate().catch((e) => console.error("[franchise] reminders", e));
  });
  return new Response(null, { status: 202 });
}
