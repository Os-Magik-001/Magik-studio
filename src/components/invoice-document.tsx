import { INVOICE_LABELS, money, readLines, readTaxLines, type Lang } from "@/lib/invoices";
import type { ReactNode } from "react";
import type { Brand } from "@/lib/brand";
import { BrandLockup } from "@/components/brand";

export type InvoiceRow = {
  number: string;
  status: string;
  issued_on: string;
  due_on: string | null;
  currency: string;
  lines: unknown;
  taxes: unknown;
  subtotal_cents: number;
  total_cents: number;
  notes: string | null;
  language: string;
  bill_to: unknown;
  issuer: unknown;
};

type Party = { name?: string; contact?: string | null; email?: string | null; phone?: string | null; address?: string | null; website?: string | null };

const longDate = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "fr" ? "fr-CA" : "en-CA", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));

// The invoice as the client receives it: a white page that prints (or saves as PDF) cleanly.
// The studio's own document: no mention of how it was made. Its labels, dates and amounts
// follow `lang` (the viewer's language); without it, the language the invoice was issued in.
// The lines and the note stay as they were written. `title`: another name for the document,
// `brand`: whose logo it carries, `children`: what comes under the totals (a franchise's statement).
// On a phone the two parties stack, and a line's quantity and unit price sit under its name;
// printed, it is always the full page.
export function InvoiceDocument({ invoice, lang: viewerLang, title, brand, children }: { invoice: InvoiceRow; lang?: Lang; title?: string; brand?: Brand; children?: ReactNode }) {
  const lang: Lang = viewerLang ?? (invoice.language === "en" ? "en" : "fr");
  const L = INVOICE_LABELS[lang];
  const lines = readLines(invoice.lines);
  const taxes = readTaxLines(invoice.taxes);
  const to = (invoice.bill_to ?? {}) as Party;
  const from = (invoice.issuer ?? {}) as Party & { payment_instructions?: string | null; taxes?: { name: string; number: string }[] };
  const m = (c: number) => money(c, invoice.currency, lang);
  const stamp = invoice.status === "paid" ? L.paid : invoice.status === "void" ? L.void : null;

  return (
    <article className="relative mx-auto w-full max-w-[820px] bg-white px-5 py-8 text-[13px] leading-relaxed text-[#1d1d1f] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] print:max-w-none print:px-0 print:py-0 print:shadow-none sm:px-14 sm:py-12">
      {stamp && (
        <div
          aria-label={stamp}
          className={`absolute top-28 right-5 rotate-[-12deg] rounded-md border-[3px] px-4 py-1 text-[22px] font-extrabold tracking-[0.2em] uppercase sm:right-12 print:right-12 ${invoice.status === "paid" ? "border-[#1f9d55] text-[#1f9d55]" : "border-[#c62828] text-[#c62828]"}`}
        >
          {stamp}
        </div>
      )}
      <header className="flex items-start justify-between gap-4 sm:gap-6 print:gap-6">
        <BrandLockup brand={brand} dark className="h-auto w-[140px] shrink-0 sm:w-[190px] print:w-[190px]" />
        <div className="min-w-0 text-right">
          <h1 className="font-display text-[24px] leading-none font-bold tracking-tight uppercase sm:text-[30px] print:text-[30px]">{title ?? L.invoice}</h1>
          <p className="mt-2 text-[13px] text-[#6e6e73]">
            {L.number} <span className="font-semibold whitespace-nowrap text-[#1d1d1f]">{invoice.number}</span>
          </p>
        </div>
      </header>
      <div className="mt-3 h-[3px] w-16 bg-accent" />

      <section className="mt-10 grid gap-6 sm:grid-cols-2 sm:gap-8 print:grid-cols-2 print:gap-8">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.from}</p>
          <PartyBlock party={from} />
        </div>
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.billTo}</p>
          <PartyBlock party={to} />
        </div>
      </section>

      <section className="mt-8 flex flex-wrap gap-x-8 gap-y-4 border-y sm:gap-x-10 print:gap-x-10 border-[#e5e5ea] py-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.issued}</p>
          <p className="mt-0.5 font-medium">{longDate(invoice.issued_on, lang)}</p>
        </div>
        {invoice.due_on && (
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.due}</p>
            <p className="mt-0.5 font-medium">{longDate(invoice.due_on, lang)}</p>
          </div>
        )}
        <div className="ml-auto text-right">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.total}</p>
          <p className="mt-0.5 text-[18px] font-bold tabular-nums">{m(invoice.total_cents)}</p>
        </div>
      </section>

      <table className="mt-8 w-full border-collapse">
        <thead>
          <tr className="text-left text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">
            <th className="pb-2 font-semibold">{L.description}</th>
            <th className="hidden w-14 pb-2 text-right font-semibold sm:table-cell print:table-cell">{L.qty}</th>
            <th className="hidden w-32 pb-2 text-right font-semibold sm:table-cell print:table-cell">{L.unit}</th>
            <th className="w-32 pb-2 text-right font-semibold">{L.amount}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-t border-[#e5e5ea] align-top">
              <td className="py-3 pr-4">
                <p className="font-semibold">{l.description}</p>
                {l.detail && <p className="mt-0.5 text-[12.5px] text-[#6e6e73]">{l.detail}</p>}
                <p className="mt-0.5 text-[12.5px] text-[#6e6e73] tabular-nums sm:hidden print:hidden">
                  {l.quantity} × {m(l.unit_cents)}
                </p>
              </td>
              <td className="hidden py-3 text-right tabular-nums sm:table-cell print:table-cell">{l.quantity}</td>
              <td className="hidden py-3 text-right tabular-nums sm:table-cell print:table-cell">{m(l.unit_cents)}</td>
              <td className="py-3 text-right font-medium tabular-nums">{m(Math.round(l.quantity * l.unit_cents))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="mt-2 ml-auto w-full max-w-[300px] border-t border-[#e5e5ea] pt-3">
        <Row label={L.subtotal} value={m(invoice.subtotal_cents)} />
        {taxes.map((t) => (
          <Row key={t.name} label={`${t.name} (${t.rate.toLocaleString(lang === "fr" ? "fr-CA" : "en-CA")} %)`} value={m(t.amount_cents)} />
        ))}
        <div className="mt-2 flex items-baseline justify-between border-t-2 border-[#1d1d1f] pt-2">
          <span className="text-[14px] font-bold">{L.total}</span>
          <span className="text-[18px] font-bold tabular-nums">{m(invoice.total_cents)}</span>
        </div>
      </section>

      {children}

      <footer className="mt-12 grid gap-6 text-[12.5px] [overflow-wrap:anywhere] text-[#3a3a3c] sm:grid-cols-2 print:grid-cols-2">
        {invoice.notes && (
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.notes}</p>
            <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
          </div>
        )}
        {from.payment_instructions && (
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.payment}</p>
            <p className="mt-1 whitespace-pre-line">{from.payment_instructions}</p>
          </div>
        )}
        {!!from.taxes?.some((t) => t.number) && (
          <div className="sm:col-span-2 print:col-span-2">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">{L.taxNumbers}</p>
            <p className="mt-1">
              {from.taxes
                .filter((t) => t.number)
                .map((t) => `${t.name} ${t.number}`)
                .join(" · ")}
            </p>
          </div>
        )}
      </footer>
    </article>
  );
}

function PartyBlock({ party }: { party: Party }) {
  return (
    <div className="mt-1.5 [overflow-wrap:anywhere]">
      <p className="text-[14px] font-semibold">{party.name}</p>
      {party.contact && <p>{party.contact}</p>}
      {party.address && <p className="whitespace-pre-line text-[#3a3a3c]">{party.address}</p>}
      {party.email && <p className="text-[#3a3a3c]">{party.email}</p>}
      {party.phone && <p className="text-[#3a3a3c]">{party.phone}</p>}
      {party.website && <p className="text-[#3a3a3c]">{party.website}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between py-0.5">
      <span className="text-[#6e6e73]">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

