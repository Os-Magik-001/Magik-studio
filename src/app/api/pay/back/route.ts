import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { keepCard } from "@/lib/pay/cards";
import { settlePage } from "@/lib/pay/charges";
import { stripeLink } from "@/lib/pay/stripe";

// The client comes back from Stripe's page. What happened there is read from Stripe itself, not
// from this address, so opening it by hand proves nothing.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const viewer = await getViewer();
  const origin = await siteOrigin();
  const to = q.get("to") === "setup" ? "/setup" : "/account/documents";
  const session = q.get("session_id") ?? "";
  const link = viewer.role === "client" ? await stripeLink(viewer.agencyId) : null;
  if (link && /^cs_[A-Za-z0-9_]{10,}$/.test(session)) {
    try {
      if (!(await keepCard(viewer.agencyId, link, session))) await settlePage(viewer.agencyId, link, session);
    } catch (e) {
      // Stripe also says it on its own, a moment later.
      console.error("[pay] back", e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.redirect(`${origin}${to}`);
}
