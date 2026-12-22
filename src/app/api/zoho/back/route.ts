import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { readState } from "@/lib/analytics/secrets";
import { connectZoho, zohoLink } from "@/lib/crm/zoho";

// Zoho's answer to the sign-in: kept, then back to CRM › Zoho, which says how it went.
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const query = request.nextUrl.searchParams;
  const back = (result: string) => NextResponse.redirect(`${origin}/crm/zoho?zoho=${result}`);
  const state = readState<{ u: string; a: string; k: string }>(query.get("state"));
  if (!state || state.k !== "zoho" || state.u !== viewer.id || state.a !== viewer.agencyId || viewer.role !== "admin") return back("failed");
  const code = query.get("code");
  if (query.get("error") || !code) return back("cancelled");
  const link = await zohoLink(viewer.agencyId);
  if (!link) return back("failed");
  const problem = await connectZoho(viewer.agencyId, link, code, `${origin}/api/zoho/back`, viewer.id);
  if (problem) console.error("[zoho] connect", problem.en);
  return back(problem ? "failed" : "connected");
}
