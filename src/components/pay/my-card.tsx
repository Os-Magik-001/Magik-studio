"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Lock } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { CardArt } from "@/components/pay/card-art";
import { Badge, Button, cx } from "@/components/ui";
import { cardLater, giveCard, payInvoice, takeCardBack } from "@/app/actions/pay";
import type { ActionResult } from "@/lib/action-result";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/onboarding";
import type { CardView } from "@/lib/pay/cards";
import { agreement, cardName, frenchDay } from "@/lib/pay/shape";

// The client's side of the card payments: they give their card on Stripe's own page, see which one
// is kept, change it or take it back, and pay an invoice themselves.

// Opens Stripe's page, and reads this one again when they come back to it: on an iPhone the page
// may open beside the app, which is still here when it closes.
function useLeave() {
  const router = useRouter();
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!gone) return;
    const back = () => {
      if (document.visibilityState !== "visible") return;
      setGone(false);
      router.refresh();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
    };
  }, [gone, router]);
  return {
    gone,
    leave: (r: ActionResult) => {
      if (!r.data?.url) return;
      setGone(true);
      window.location.assign(r.data.url);
    },
  };
}

export function GiveCard({ from, className, children }: { from: "setup" | "documents"; className?: string; children?: React.ReactNode }) {
  const t = useT();
  const brand = useBrand();
  const { gone, leave } = useLeave();
  return (
    <ActionForm action={giveCard} onSuccess={leave} className={cx("flex flex-col gap-4 [&>p[role=alert]]:mt-0 [&>p[role=alert]]:text-[15px]", className)}>
      <input type="hidden" name="from" value={from} />
      <label className="flex cursor-pointer items-start gap-3 text-[14.5px] leading-relaxed text-ink-2">
        <input type="checkbox" name="agree" value="1" required className="pay-agree" />
        {t(agreement(brand.studio))}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton className="h-12! px-7! text-[16px]!" disabled={gone} pendingText={t("Opening…", "Ouverture…")}>
          {gone ? t("Opening…", "Ouverture…") : t("Add my card", "Ajouter ma carte")} {!gone && <ArrowRight size={17} aria-hidden />}
        </SubmitButton>
        {children}
      </div>
      <p className="flex items-center gap-2 text-[13.5px] text-muted">
        <Lock size={14} aria-hidden className="shrink-0" /> {t("Typed on Stripe's secure page. We never see the number.", "Saisie sur la page sécurisée de Stripe. Nous ne voyons jamais le numéro.")}
      </p>
    </ActionForm>
  );
}

// ---------------------------------------------------------------- in the setup

export function CardStep({ name, required }: { name: string; required: boolean }) {
  const t = useT();
  return (
    <div className="grid flex-1 items-center gap-8 py-4 lg:grid-cols-2 lg:gap-12">
      <div className="@container flex justify-center">
        <CardArt card={null} name={name} width={380} className="animate-rise-in" />
      </div>
      <div>
        <h1 className="font-display text-[32px] leading-tight font-bold tracking-tight text-ink">{t("Your card", "Votre carte")}</h1>
        <p className="mt-2 text-[16px] text-ink-2">{t("Your invoices are then paid for you. Nothing is charged now.", "Vos factures se paient ensuite toutes seules. Rien n'est prélevé maintenant.")}</p>
        <GiveCard from="setup" className="mt-6" />
        {!required && (
          <form action={cardLater} className="mt-3">
            <Button variant="ghost">{t("Later", "Plus tard")}</Button>
          </form>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- in Documents

export function MyCard({ card, name, currency, monthly, test }: { card: CardView | null; name: string; currency: string; monthly: number | null; test: boolean }) {
  const t = useT();
  const [asking, setAsking] = useState<"change" | "remove" | null>(null);
  return (
    <section className="lg relative isolate rounded-[26px] p-5 @min-[40rem]:p-7">
      <div className="grid items-center gap-6 @min-[46rem]:grid-cols-[320px_1fr] @min-[46rem]:gap-9">
        <div className="@container flex justify-center">
          <CardArt card={card} name={name} width={320} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 className="flex flex-wrap items-center gap-2.5 text-[21px] font-semibold tracking-[-0.01em] text-ink">
              {card ? cardName(card, t.lang) : t("Add your card", "Ajoutez votre carte")}
              {test && <Badge tone="warning">Test</Badge>}
              {card?.age === "expired" && <Badge tone="danger">{t("Expired", "Expirée")}</Badge>}
              {card?.age === "soon" && <Badge tone="warning">{t("Expires soon", "Expire bientôt")}</Badge>}
            </h2>
            {!card && <p className="mt-1 text-[15px] text-muted">{t("Your invoices are then paid for you.", "Vos factures se paient ensuite toutes seules.")}</p>}
            {card?.monthly && monthly !== null && (
              <p className="mt-2 flex items-center gap-2 text-[15.5px] text-ink-2">
                <CalendarDays size={17} aria-hidden className="shrink-0 text-accent" />
                {t(`${formatMoney(monthly, currency, "en")} on ${formatCalendarDate(card.monthly.on, "date", "en")}, then every month`, `${formatMoney(monthly, currency, "fr")} le ${frenchDay(formatCalendarDate(card.monthly.on, "date", "fr"))}, puis chaque mois`)}
              </p>
            )}
          </div>
          {!card || asking === "change" ? (
            <GiveCard from="documents">
              {asking === "change" && (
                <Button type="button" variant="ghost" onClick={() => setAsking(null)}>
                  {t("Keep this one", "Garder celle-ci")}
                </Button>
              )}
            </GiveCard>
          ) : asking === "remove" ? (
            <ActionForm action={takeCardBack} onSuccess={() => setAsking(null)} className="flex flex-col gap-3">
              <p className="text-[15px] text-ink">
                {card.monthly ? t("Remove this card? The monthly charge stops too.", "Retirer cette carte ? Le prélèvement mensuel s'arrête aussi.") : t("Remove this card? You'll pay each invoice yourself.", "Retirer cette carte ? Vous paierez chaque facture vous-même.")}
              </p>
              <div className="flex flex-wrap gap-2">
                <SubmitButton variant="danger" pendingText={t("Removing…", "Retrait…")}>
                  {t("Remove", "Retirer")}
                </SubmitButton>
                <Button type="button" variant="ghost" autoFocus onClick={() => setAsking(null)}>
                  {t("Keep it", "Garder")}
                </Button>
              </div>
            </ActionForm>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => setAsking("change")}>
                {t("Change card", "Changer de carte")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAsking("remove")}>
                {t("Remove", "Retirer")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// "Pay" on an invoice: Stripe's page, with any card.
export function PayInvoice({ invoiceId }: { invoiceId: string }) {
  const t = useT();
  const { gone, leave } = useLeave();
  return (
    <ActionForm action={payInvoice} onSuccess={leave} className="contents [&>p]:order-last [&>p]:w-full [&>p]:text-right">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <SubmitButton size="sm" disabled={gone} pendingText={t("Opening…", "Ouverture…")}>
        {gone ? t("Opening…", "Ouverture…") : t("Pay", "Payer")}
      </SubmitButton>
    </ActionForm>
  );
}
