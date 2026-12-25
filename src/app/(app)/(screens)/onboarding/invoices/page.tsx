import Link from "next/link";
import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { WELCOME, requireRole } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import { formatMoney } from "@/lib/onboarding";
import { billedTo, readTaxes } from "@/lib/invoices";
import { formatCalendarDate } from "@/lib/dates";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { clientFaces } from "@/lib/client-pictures";
import { PageFace } from "@/components/analytics/page-face";
import { ChargeInvoice } from "@/components/pay/charge";
import { cardsOf } from "@/lib/pay/cards";
import { lastCharges } from "@/lib/pay/charges";
import { whyFailed } from "@/lib/pay/shape";
import { stripeLink } from "@/lib/pay/stripe";
import { setInvoiceStatus } from "@/app/actions/onboarding";
import { SubmitButton } from "@/components/action-form";
import { StudioSettingsForm } from "../forms";
import { OnboardingTabs } from "../progress";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import { l, plural } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Invoices", "Factures") };
}

const TONE = { issued: "neutral", sent: "accent", paid: "success", void: "danger" } as const;
const LABEL = {
  issued: l("Ready to send", "Prête à envoyer"),
  sent: l("Sent", "Envoyée"),
  paid: l("Paid", "Payée"),
  void: l("Void", "Annulée"),
} as const;

export default async function InvoicesPage() {
  const t = await getT();
  const viewer = await requireRole(...WELCOME);
  const admin = await agencyDb();
  const [{ data: invoices }, { data: settings }, faces] = await Promise.all([
    admin.from("invoices").select("id, number, status, total_cents, currency, issued_on, due_on, bill_to, clients(id, name, agency_id)").order("created_at", { ascending: false }).limit(200),
    admin.from("studio_settings").select("*").maybeSingle(),
    clientFaces(),
  ]);
  // A manager charges the card right here, when the client gave one.
  const link = viewer.role === "admin" ? await stripeLink(viewer.agencyId) : null;
  const unpaid = (invoices ?? []).filter((i) => i.status === "issued" || i.status === "sent").map((i) => i.id);
  const [cards, tried] = await Promise.all([link ? cardsOf(viewer.agencyId, link.live) : null, link ? lastCharges(viewer.agencyId, link.live, unpaid) : null]);
  const outstanding = (invoices ?? []).filter((i) => i.status === "issued" || i.status === "sent");
  const currency = settings?.currency ?? "CAD";
  const owed = formatMoney(outstanding.reduce((s, i) => s + i.total_cents, 0), currency, t.lang);

  return (
    <WindowPage>
      <PageHeader
        eyebrow={viewer.role === "support" ? undefined : t("Sales", "Ventes")}
        title={t("Onboarding", "Accueil client")}
        description={`${t("Outstanding:", "À percevoir :")} ${owed} ${t("on", "sur")} ${outstanding.length} ${plural(t.lang, outstanding.length, l("invoice", "facture"), l("invoices", "factures"))}.`}
      />
      <OnboardingTabs active="invoices" manager={viewer.role === "admin"} />
      <div className="grid gap-6 @min-[80rem]:grid-cols-[minmax(0,1fr)_420px]">
        {!invoices?.length ? (
          <EmptyState title={t("No invoices yet", "Aucune facture pour l'instant")}>{t("They're made in each client's onboarding, from the pack.", "Elles se créent dans l'accueil de chaque client, à partir du forfait.")}</EmptyState>
        ) : (
          <Card className="h-fit overflow-hidden">
            <ul className="divide-y divide-white/[0.07]">
              {invoices.map((i) => {
                const last = tried?.get(i.id);
                // Handed over to a franchise since: the invoice stays here, their folder is there.
                const here = i.clients?.agency_id === viewer.agencyId;
                const card = i.clients && here && unpaid.includes(i.id) && !last?.busy ? cards?.get(i.clients.id)?.card : null;
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5">
                    <PageFace src={(i.clients && faces.get(i.clients.id)) ?? null} name={i.clients?.name ?? "?"} size={34} />
                    <div className="min-w-0 flex-1 basis-[190px]">
                      <p className="text-[14px] font-medium text-ink">
                        {i.clients && here ? (
                          <Link href={`/onboarding/${i.clients.id}?step=invoice`} className="hover:text-accent">
                            {i.clients.name}
                          </Link>
                        ) : (
                          i.clients?.name || billedTo(i.bill_to) || t("Client removed", "Client supprimé")
                        )}
                      </p>
                      <p className="text-[12.5px] text-muted">
                        {i.number} · {formatCalendarDate(i.issued_on, "date", t.lang)}
                        {i.due_on && i.status !== "paid" && i.status !== "void" && ` · ${t("due", "échéance le")} ${formatCalendarDate(i.due_on, "date", t.lang)}`}
                      </p>
                      {last?.status === "failed" && <p className="text-[13px] text-danger">{t(whyFailed(last.problem))}</p>}
                    </div>
                    <span className="text-[14px] font-semibold text-ink tabular-nums">{formatMoney(i.total_cents, i.currency, t.lang)}</span>
                    {last?.busy ? (
                      <Badge tone="accent">{t("Payment under way", "Paiement en cours")}</Badge>
                    ) : (
                      <Badge tone={TONE[i.status as keyof typeof TONE] ?? "neutral"}>{i.status in LABEL ? t(LABEL[i.status as keyof typeof LABEL]) : i.status}</Badge>
                    )}
                    <a href={`/invoices/${i.id}`} target="_blank" rel="noreferrer" aria-label={t(`Open invoice ${i.number}`, `Ouvrir la facture ${i.number}`)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-white/10 hover:text-ink">
                      <ExternalLink size={15} aria-hidden />
                    </a>
                    {!here && unpaid.includes(i.id) && !last?.busy && (
                      <form action={setInvoiceStatus}>
                        <input type="hidden" name="invoiceId" value={i.id} />
                        <input type="hidden" name="status" value="paid" />
                        <SubmitButton size="sm" variant="secondary" pendingText={t("Saving…", "Enregistrement…")}>
                          {t("Mark as paid", "Marquer comme payée")}
                        </SubmitButton>
                      </form>
                    )}
                    {card && link && i.clients && <ChargeInvoice invoiceId={i.id} cents={i.total_cents} currency={i.currency} name={i.clients.name} card={card} test={!link.live} />}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {viewer.role === "admin" && settings && (
          <Card className="h-fit">
            <CardHeader title={t("Invoice details", "Détails de facturation")} description={t("Printed on every new invoice.", "Imprimés sur chaque nouvelle facture.")} />
            <div className="p-5">
              <StudioSettingsForm settings={{ ...settings, taxes: readTaxes(settings.taxes) }} />
            </div>
          </Card>
        )}
      </div>
    </WindowPage>
  );
}
