import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { InvoiceDocument } from "@/components/invoice-document";
import { PrintButton } from "./print-button";
import { getT } from "@/lib/i18n-server";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Invoice", "Facture") };
}

// An invoice on its own page, to print or save as PDF. Sales see every invoice, a client
// their own (RLS decides); the client service, which makes them during the onboarding, every one
// of its studio.
export default async function InvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  const t = await getT();
  const viewer = await getViewer();
  if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) notFound();
  const supabase = viewer.role === "support" ? await agencyDb() : await createClient();
  const { data: invoice } = await supabase.from("invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!invoice) notFound();
  return (
    <main className="min-h-dvh bg-[#e9e9ee] px-4 py-8 print:bg-white print:p-0">
      <div className="no-print mx-auto mb-5 flex max-w-[820px] items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-[#3a3a3c]">{invoice.number}</p>
        <PrintButton label={t("Print or save as PDF", "Imprimer ou enregistrer en PDF")} />
      </div>
      <InvoiceDocument invoice={invoice} lang={t.lang} />
    </main>
  );
}
