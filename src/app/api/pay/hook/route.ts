import { cardGone, cardMoved, keepCard } from "@/lib/pay/cards";
import { chargeEvent, settlePage } from "@/lib/pay/charges";
import { stripeLink } from "@/lib/pay/stripe";
import { isSigned } from "@/lib/pay/wire";

// Where Stripe says how things went: a card given, a payment made or refused, a new card sent by
// the bank. ?studio= names the studio whose account it is; the signature proves it. Everything it
// says is safe to hear twice. An error answers 500: Stripe then says it again later.
export const maxDuration = 60;

export async function POST(request: Request) {
  const agencyId = new URL(request.url).searchParams.get("studio") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(agencyId)) return new Response("Not found", { status: 404 });
  const body = await request.text();
  const link = await stripeLink(agencyId);
  if (!link?.webhookSecret || !isSigned(link.webhookSecret, request.headers.get("stripe-signature"), body)) return new Response("Bad signature", { status: 400 });
  const event = JSON.parse(body) as { type: string; livemode: boolean; data: { object: Record<string, unknown> } };
  if (event.livemode !== link.live) return new Response(null, { status: 200 });
  const it = event.data.object as { id: string; mode?: string };
  try {
    if (event.type.startsWith("checkout.session.")) await (it.mode === "setup" ? keepCard(agencyId, link, it.id) : settlePage(agencyId, link, it.id));
    else if (event.type === "payment_method.detached") await cardGone(agencyId, link.live, it.id);
    else if (event.type.startsWith("payment_method.")) await cardMoved(agencyId, event.data.object as Parameters<typeof cardMoved>[1]);
    else await chargeEvent(agencyId, link, event);
  } catch (e) {
    console.error("[pay] event", event.type, e instanceof Error ? e.message : e);
    return new Response("Try again", { status: 500 });
  }
  return new Response(null, { status: 200 });
}
