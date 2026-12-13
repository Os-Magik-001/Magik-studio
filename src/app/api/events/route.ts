import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { calendarEvents } from "@/lib/calendar-data";
import { googleEvents } from "@/lib/google-calendar";

const DAY = 86_400_000;

// The Calendar app's events between two instants, for the signed-in person (RLS), with their
// Google Calendar's.
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  const from = Date.parse(request.nextUrl.searchParams.get("from") ?? "");
  const to = Date.parse(request.nextUrl.searchParams.get("to") ?? "");
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 120 * DAY) {
    return NextResponse.json({ error: "from and to: two instants, at most 120 days apart" }, { status: 400 });
  }
  const range = [new Date(from).toISOString(), new Date(to).toISOString()] as const;
  // The person's own Google events too, when they connected Google Calendar.
  const [own, google] = await Promise.all([calendarEvents(viewer, ...range), googleEvents(viewer, ...range)]);
  const events = google.length ? [...own, ...google].sort((a, b) => a.start.localeCompare(b.start)) : own;
  return NextResponse.json({ events }, { headers: { "cache-control": "private, no-store" } });
}
