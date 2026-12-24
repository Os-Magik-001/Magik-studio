import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { clientFaces } from "@/lib/client-pictures";
import { getT } from "@/lib/i18n-server";
import { cardsOf, monthlyPrice } from "@/lib/pay/cards";
import { lastCharges } from "@/lib/pay/charges";
import { dayAfter, nextMonth, studioDay, whyFailed } from "@/lib/pay/shape";
import { accountState, stripeLink } from "@/lib/pay/stripe";
import { agencyDb } from "@/lib/supabase/agency";
import { OnboardingTabs } from "../progress";
import { StripeAccount, StripeGuide } from "./guide";
import { Payers, type PayerRow } from "./payers";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Payments", "Paiements") };
}

// The clients' cards, for the managers: the studio's Stripe account linked once, then each client
// with their card, what they owe, and their month charged automatically.
export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  const viewer = await requireRole("admin");
  const [t, { change }, link] = await Promise.all([getT(), searchParams, stripeLink(viewer.agencyId)]);
  return (
    <WindowPage>
      <PageHeader title={t("Onboarding", "Accueil client")} />
      <OnboardingTabs active="payments" manager />
      <div className="mx-auto flex w-full max-w-[940px] flex-col gap-5">
        {!link || change === "key" ? (
          <StripeGuide replacing={!!link} />
        ) : (
          <>
            <StripeAccount name={link.accountName} live={link.live} ready={(await accountState(link.key)).ready} cardRequired={link.cardRequired} />
            <Payers rows={await payers(viewer.agencyId, link.live)} live={link.live} first={nextFirst()} tomorrow={dayAfter(studioDay())} />
          </>
        )}
      </div>
    </WindowPage>
  );

  async function payers(agencyId: string, live: boolean): Promise<PayerRow[]> {
    const db = await agencyDb();
    const [{ data: clients }, { data: invoices }, cards, faces] = await Promise.all([
      db.from("clients").select("id, name, packs(name, price_cents, billing)").order("name").limit(500),
      db.from("invoices").select("id, client_id, number, total_cents, currency").in("status", ["issued", "sent"]).order("created_at").limit(500),
      cardsOf(agencyId, live),
      clientFaces(),
    ]);
    const tried = await lastCharges(agencyId, live, (invoices ?? []).map((i) => i.id));
    const prices = new Map<number, { total: number; currency: string }>();
    for (const cents of new Set((clients ?? []).flatMap((c) => [c.packs?.billing === "monthly" ? c.packs.price_cents : 0, cards.get(c.id)?.card?.monthly?.cents ?? 0]))) {
      if (cents > 0) prices.set(cents, await monthlyPrice(db, cents));
    }
    const rows = (clients ?? []).map((c): PayerRow => {
      const known = cards.get(c.id);
      const pack = c.packs?.billing === "monthly" && c.packs.price_cents > 0 ? c.packs : null;
      const on = known?.card?.monthly ?? null;
      return {
        id: c.id,
        name: c.name,
        face: faces.get(c.id) ?? null,
        card: known?.card ?? null,
        asked: !!known?.row.asked_at,
        invoices: (invoices ?? [])
          .filter((i) => i.client_id === c.id)
          .map((i) => {
            const last = tried.get(i.id);
            return { id: i.id, number: i.number, cents: i.total_cents, currency: i.currency, waiting: !!last?.busy, problem: last?.status === "failed" ? t(whyFailed(last.problem)) : null };
          }),
        pack: pack ? { name: pack.name, cents: pack.price_cents, ...prices.get(pack.price_cents)! } : null,
        monthly: on ? { on: on.on, ...prices.get(on.cents)! } : null,
      };
    });
    // Who can be charged now, then who has a card, then the others.
    const rank = (r: PayerRow) => (r.card && r.invoices.length ? 0 : r.card ? 1 : r.invoices.length ? 2 : 3);
    return rows.sort((a, b) => rank(a) - rank(b));
  }
}

// The first of next month, the day most studios charge.
function nextFirst() {
  return nextMonth(`${studioDay().slice(0, 7)}-01`, 1);
}
