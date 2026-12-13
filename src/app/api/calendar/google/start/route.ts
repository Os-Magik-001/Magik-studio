import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { appKeys } from "@/lib/analytics/apps";
import { answerUrl, type ConnectState } from "@/lib/analytics/connect";
import { signState } from "@/lib/analytics/secrets";
import { calendarAuthorizeUrl } from "@/lib/google-calendar";

// Connecting one's own Google Calendar: off to Google to say yes. The answer comes back to
// /api/connect/google/callback (the address the studio already registered with Google).
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const from = request.nextUrl.searchParams.get("from") === "calendar" ? "/calendar" : "/account/calendar";
  const app = (await appKeys(viewer.agencyId)).google;
  if (!app) return NextResponse.redirect(`${origin}${from}?google=not-ready`);
  const state = signState({ u: viewer.id, a: viewer.agencyId, c: null, p: "google", o: origin, z: "UTC", k: "calendar", b: from } satisfies ConnectState);
  return NextResponse.redirect(calendarAuthorizeUrl(app, answerUrl(origin, "google", app.own), state, viewer.email));
}
