import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { signState } from "@/lib/analytics/secrets";
import { mailApp, mailAuthorizeUrl } from "@/lib/crm/mail";

// A person signs in with their own Microsoft 365 mailbox. The answer comes back to ../back, the
// address the studio registered with Microsoft. `from`: the contact whose file they came from.
export async function GET(request: Request) {
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const from = new URL(request.url).searchParams.get("from");
  const back = from && /^[0-9a-f-]{36}$/i.test(from) ? `/crm/contacts/${from}` : "/crm/mail";
  const app = viewer.role === "admin" || viewer.role === "seller" ? await mailApp(viewer.agencyId) : null;
  if (!app) return NextResponse.redirect(`${origin}/crm/mail`);
  const state = signState({ u: viewer.id, a: viewer.agencyId, k: "mail", b: back });
  return NextResponse.redirect(mailAuthorizeUrl(app, `${origin}/api/mail/back`, state, viewer.email));
}
