"use client";

import { useState } from "react";
import { CalendarDays, CalendarOff, CreditCard } from "lucide-react";
import { monthlyOff, monthlyOn } from "@/app/actions/pay";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageFace } from "@/components/analytics/page-face";
import { useT } from "@/components/i18n";
import { AskCard, ChargeInvoice } from "@/components/pay/charge";
import { Badge, Button, EmptyState, Input } from "@/components/ui";
import { formatCalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/onboarding";
import type { CardView } from "@/lib/pay/cards";
import { cardName, frenchDay } from "@/lib/pay/shape";

export type PayerRow = {
  id: string;
  name: string;
  face: string | null;
  card: CardView | null;
  asked: boolean;
  invoices: { id: string; number: string; cents: number; currency: string; waiting: boolean; problem: string | null }[];
  // Their monthly pack, and what it comes to with taxes.
  pack: { name: string; cents: number; total: number; currency: string } | null;
  monthly: { on: string; total: number; currency: string } | null;
};

// Each client, their card, and what can be charged to it.
export function Payers({ rows, live, first, tomorrow }: { rows: PayerRow[]; live: boolean; first: string; tomorrow: string }) {
  const t = useT();
  if (!rows.length) return <EmptyState title={t("No clients yet", "Aucun client pour l'instant")} />;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <Payer key={r.id} row={r} live={live} first={first} tomorrow={tomorrow} />
      ))}
    </ul>
  );
}

function Payer({ row, live, first, tomorrow }: { row: PayerRow; live: boolean; first: string; tomorrow: string }) {
  const t = useT();
  const { card } = row;
  return (
    <li className="lg rounded-[24px] p-4 @min-[40rem]:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <PageFace src={row.face} name={row.name} size={48} />
        <div className="min-w-0 flex-1 basis-[170px]">
          <h3 className="truncate text-[18px] font-semibold tracking-[-0.01em] text-ink">{row.name}</h3>
          <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">
            <CreditCard size={16} aria-hidden className={card ? "text-success" : undefined} />
            {card ? cardName(card, t.lang) : row.asked ? t("Card asked for", "Carte demandée") : t("No card", "Pas de carte")}
            {card?.age === "expired" && <Badge tone="danger">{t("Expired", "Expirée")}</Badge>}
            {card?.age === "soon" && <Badge tone="warning">{t("Expires soon", "Expire bientôt")}</Badge>}
          </p>
        </div>
        {card ? live && (row.pack || row.monthly) && <Monthly row={row} first={first} tomorrow={tomorrow} /> : <AskCard clientId={row.id} again={row.asked} />}
      </div>
      {row.invoices.map((i) => (
        <div key={i.id} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/[0.07] pt-3 @min-[40rem]:ml-16">
          <div className="min-w-0 flex-1 basis-[150px]">
            <p className="text-[19px] font-semibold text-ink tabular-nums">{formatMoney(i.cents, i.currency, t.lang)}</p>
            <p className="text-[14px] text-muted">{i.number}</p>
            {i.problem && <p className="mt-0.5 text-[14.5px] text-danger">{i.problem}</p>}
          </div>
          {i.waiting ? (
            <Badge tone="accent">{t("Payment under way", "Paiement en cours")}</Badge>
          ) : card ? (
            <ChargeInvoice invoiceId={i.id} cents={i.cents} currency={i.currency} name={row.name} card={card} test={!live} />
          ) : (
            <Badge tone="neutral">{t("To pay", "À payer")}</Badge>
          )}
        </div>
      ))}
    </li>
  );
}

// Their pack, charged every month on its own: off until a manager picks the first day.
function Monthly({ row, first, tomorrow }: { row: PayerRow; first: string; tomorrow: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { monthly, pack } = row;
  if (monthly) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex items-center gap-2 text-[15px] text-ink-2">
          <CalendarDays size={17} aria-hidden className="shrink-0 text-accent" />
          <span>
            <strong className="font-semibold text-ink tabular-nums">{formatMoney(monthly.total, monthly.currency, t.lang)}</strong>
            {t(" each month", " par mois")}
            <span className="block text-[13.5px] text-muted">
              {t(`Next: ${formatCalendarDate(monthly.on, "date", "en")}`, `Prochain : ${frenchDay(formatCalendarDate(monthly.on, "date", "fr"))}`)}
            </span>
          </span>
        </p>
        <ActionForm action={monthlyOff} className="[&>p]:mt-0">
          <input type="hidden" name="clientId" value={row.id} />
          <SubmitButton variant="ghost" size="sm" pendingText={t("Stopping…", "Arrêt…")}>
            <CalendarOff size={14} aria-hidden /> {t("Stop", "Arrêter")}
          </SubmitButton>
        </ActionForm>
      </div>
    );
  }
  if (!pack) return null;
  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        <CalendarDays size={16} aria-hidden /> {t("Charge every month", "Prélever chaque mois")}
      </Button>
    );
  }
  return (
    <div onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpen(false))} className="lg-row w-full basis-full rounded-[18px] p-4">
      <ActionForm action={monthlyOn} onSuccess={() => setOpen(false)} className="flex flex-wrap items-end gap-3 [&>p]:mt-0 [&>p]:w-full [&>p]:text-[15px]">
        <input type="hidden" name="clientId" value={row.id} />
        <input type="hidden" name="cents" value={pack.cents} />
        <p className="min-w-0 flex-1 basis-[200px] self-center text-[16px]! text-ink">
          <strong className="font-semibold tabular-nums">{formatMoney(pack.total, pack.currency, t.lang)}</strong> {t("each month", "par mois")}
          <span className="block text-[14px] text-muted">
            {pack.name}, {t("taxes included. The client is told.", "taxes incluses. Le client est averti.")}
          </span>
        </p>
        <label className="flex flex-col gap-1.5 text-[13.5px] font-medium text-ink-2">
          {t("First time on", "Première fois le")}
          <Input type="date" name="on" defaultValue={first} min={tomorrow} required className="w-[170px] [color-scheme:dark]" />
        </label>
        <span className="flex gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            {t("Cancel", "Annuler")}
          </Button>
          <SubmitButton pendingText={t("Starting…", "Activation…")}>{t("Turn on", "Activer")}</SubmitButton>
        </span>
      </ActionForm>
    </div>
  );
}
