import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { appKeys } from "@/lib/analytics/apps";
import { answerUrl, canManage, resolveScope, type ConnectState } from "@/lib/analytics/connect";
import { googleAuthorizeUrl } from "@/lib/analytics/google";
import { LEAD_SCOPES, metaAuthorizeUrl } from "@/lib/analytics/meta";
import { signState } from "@/lib/analytics/secrets";
import { validZone } from "@/lib/analytics/time";
import { scopeParam } from "@/lib/analytics/types";

// Step one of connecting pages: send the person to Meta or Google to sign in and say yes. The
// answer comes back to ../callback.
export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const viewer = await getViewer();
  const origin = await siteOrigin();
  // The CRM's sign-in for the leads of the studio's lead ads: its manager's, with the permissions
  // of Meta's lead ads use case.
  if (request.nextUrl.searchParams.get("k") === "leads") {
    const back = `${origin}/crm/ads`;
    if (provider !== "meta" || viewer.role !== "admin") return NextResponse.redirect(back);
    const app = (await appKeys(viewer.agencyId)).meta;
    if (!app) return NextResponse.redirect(`${back}?connect=not-ready`);
    const state = signState({ u: viewer.id, a: viewer.agencyId, c: null, p: "meta", o: origin, z: validZone(request.nextUrl.searchParams.get("tz")), k: "leads" } satisfies ConnectState);
    return NextResponse.redirect(metaAuthorizeUrl(app, answerUrl(origin, "meta", app.own), state, LEAD_SCOPES));
  }
  const scope = await resolveScope(viewer, request.nextUrl.searchParams.get("for"));
  if (!scope || !canManage(viewer, scope) || (provider !== "meta" && provider !== "google")) return NextResponse.redirect(`${origin}/analytics`);
  const back = `${origin}/analytics/pages?for=${scopeParam(scope)}`;
  const keys = await appKeys(viewer.agencyId);
  const app = provider === "meta" ? keys.meta : keys.google;
  if (!app) return NextResponse.redirect(`${back}&connect=not-ready`);
  const state = signState({
    u: viewer.id,
    a: viewer.agencyId,
    c: scope.clientId,
    p: provider,
    o: origin,
    z: validZone(request.nextUrl.searchParams.get("tz")),
  } satisfies ConnectState);
  const answer = answerUrl(origin, provider, app.own);
  return NextResponse.redirect(provider === "meta" ? metaAuthorizeUrl(keys.meta!, answer, state) : googleAuthorizeUrl(keys.google!, answer, state));
}
