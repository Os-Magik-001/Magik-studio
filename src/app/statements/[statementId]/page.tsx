import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice-document";
import { getViewer } from "@/lib/auth";
import { MAGIK } from "@/lib/brand";
import { formatCalendarDate } from "@/lib/dates";
import { house } from "@/lib/franchise/data";
import { sayShare } from "@/lib/franchise/share";
import { getT } from "@/lib/i18n-server";
import { money } from "@/lib/invoices";
import { studioDay } from "@/lib/pay/shape";
import { monthTitle } from "@/lib/report/month";
import { createPlatformClient } from "@/lib/supabase/admin";
import { PrintButton } from "../../invoices/[invoiceId]/print-button";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Statement", "Relevé"), robots: { index: false, follow: false } };
}

// A franchise's monthly statement on its own page, to print or save as PDF: the first studio's
// share, and every payment it is worked out from. For the first studio's owner, and the managers
// of that franchise.
export default async function StatementPage({ params }: { params: Promise<{ statementId: string }> }) {
  const [{ statementId }, t, viewer] = await Promise.all([params, getT(), getViewer()]);
  if (!/^[0-9a-f-]{36}$/i.test(statementId)) notFound();
  if (!viewer.platformAdmin && viewer.role !== "admin") notFound();
  const db = createPlatformClient();
  let ask = db.from("franchise_statements").select("*, franchises!inner(contact_name, email, phone, agencies!franchises_agency_id_fkey(slug, name, studio_settings(business_name, address, email, phone))), franchise_lines(number, client, paid_on, amount_cents)").eq("id", statementId);
  if (!viewer.platformAdmin) ask = ask.eq("agency_id", viewer.agencyId);
  const [{ data: s }, first] = await Promise.all([ask.maybeSingle(), house()]);
  if (!s) notFound();
  const agency = s.franchises.agencies;
  const to = agency?.studio_settings;
  const month = monthTitle(s.month.slice(0, 7), t.lang);
  const number = `${(agency?.slug ?? "").toUpperCase()}-${s.month.slice(0, 7)}`;
  const m = (c: number) => money(Number(c), s.currency, t.lang);
  const lines = [...s.franchise_lines].sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  return (
    <main className="min-h-dvh bg-[#e9e9ee] px-4 py-8 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-5 flex max-w-[820px] items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-[#3a3a3c]">{number}</p>
        <PrintButton label={t("Print or save as PDF", "Imprimer ou enregistrer en PDF")} />
      </div>
      <InvoiceDocument
        lang={t.lang}
        brand={MAGIK}
        title={t("Statement", "Relevé")}
        invoice={{
          number,
          status: s.paid_at ? "paid" : "issued",
          issued_on: studioDay(new Date(s.created_at)),
          due_on: Number(s.total_cents) > 0 ? s.due_on : null,
          currency: s.currency,
          lines: [{ description: t(`Franchise share, ${sayShare(Number(s.share), "en")}`, `Redevance de franchise, ${sayShare(Number(s.share), "fr")}`), detail: t(`${month}: ${m(s.received_cents)} received from clients, before taxes`, `${month} : ${m(s.received_cents)} encaissés des clients, avant taxes`), quantity: 1, unit_cents: Number(s.share_cents) }],
          taxes: s.taxes,
          subtotal_cents: Number(s.share_cents),
          total_cents: Number(s.total_cents),
          notes: null,
          language: t.lang,
          bill_to: { name: to?.business_name || agency?.name, contact: s.franchises.contact_name, address: to?.address, email: to?.email || s.franchises.email, phone: to?.phone || s.franchises.phone },
          issuer: first,
        }}
      >
        <section className="mt-10">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{t("Payments received from clients", "Paiements reçus des clients")}</p>
          {lines.length ? (
            <table className="mt-2 w-full border-collapse text-[12.5px]">
              <tbody>
                {lines.map((x, i) => (
                  <tr key={i} className="border-t border-[#e5e5ea]">
                    <td className="w-28 py-2 pr-3 text-[#6e6e73]">{formatCalendarDate(x.paid_on, "dayMonth", t.lang)}</td>
                    <td className="py-2 pr-3 font-medium">{x.client}</td>
                    <td className="py-2 pr-3 text-[#6e6e73]">{x.number}</td>
                    <td className="py-2 text-right tabular-nums">{m(x.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-[#6e6e73]">{t("None this month.", "Aucun ce mois-ci.")}</p>
          )}
        </section>
      </InvoiceDocument>
    </main>
  );
}
