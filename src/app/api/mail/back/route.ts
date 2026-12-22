import { NextResponse, after, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { readState } from "@/lib/analytics/secrets";
import { connectMailbox, mailApp, readMailbox } from "@/lib/crm/mail";

// Microsoft's answer to a person's sign-in: the mailbox is kept, its recent mail read, and they
// go back where they came from, which says how it went (?mail=...).
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const query = request.nextUrl.searchParams;
  const state = readState<{ u: string; a: string; k: string; b?: string }>(query.get("state"));
  const page = state?.b && /^\/crm\/(mail|contacts\/[0-9a-f-]{36})$/i.test(state.b) ? state.b : "/crm/mail";
  const back = (result: string) => NextResponse.redirect(`${origin}${page}?mail=${result}`);
  if (!state || state.k !== "mail" || state.u !== viewer.id || state.a !== viewer.agencyId) return back("failed");
  const code = query.get("code");
  if (query.get("error")) {
    console.error("[mail] sign-in", query.get("error"), (query.get("error_description") ?? "").slice(0, 200));
    return back(/AADSTS65001|consent/i.test(query.get("error_description") ?? "") ? "consent" : query.get("error") === "access_denied" ? "cancelled" : "failed");
  }
  if (!code) return back("cancelled");
  const app = await mailApp(viewer.agencyId);
  if (!app) return back("failed");
  const problem = await connectMailbox(viewer.agencyId, viewer.id, app, code, `${origin}/api/mail/back`);
  if (problem) {
    console.error("[mail] connect", problem.en);
    return back("failed");
  }
  const agency = viewer.agencyId;
  const me = viewer.id;
  after(() => readMailbox(agency, me).catch((e) => console.error("[mail] first read", e)));
  return back("connected");
}
