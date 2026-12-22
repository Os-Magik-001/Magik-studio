import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { signState } from "@/lib/analytics/secrets";
import { zohoAuthorizeUrl, zohoLink } from "@/lib/crm/zoho";

// A studio manager signs in at Zoho to link the studio's Zoho CRM. The answer comes back to
// ../back, the address the manager gave Zoho.
export async function GET() {
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const link = viewer.role === "admin" ? await zohoLink(viewer.agencyId) : null;
  if (!link) return NextResponse.redirect(`${origin}/crm/zoho`);
  const state = signState({ u: viewer.id, a: viewer.agencyId, k: "zoho" });
  return NextResponse.redirect(zohoAuthorizeUrl(link, `${origin}/api/zoho/back`, state));
}
