"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Button } from "@/components/ui";
import { chargeCard, requestCard } from "@/app/actions/pay";
import { formatMoney } from "@/lib/onboarding";
import { cardName, type CardLook } from "@/lib/pay/shape";

// "Charge" on an unpaid invoice, for a manager: a short question with the amount and the card,
// then the bank's answer. Refused, the question closes and the row says why. In a row, put it
// last: the question takes the line below.
export function ChargeInvoice({ invoiceId, cents, currency, name, card, test }: { invoiceId: string; cents: number; currency: string; name: string; card: CardLook; test: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const amount = formatMoney(cents, currency, t.lang);
  if (!open) {
    return (
      <Button type="button" variant="primary" onClick={() => setOpen(true)} aria-label={t(`Charge ${amount} to ${name}`, `Prélever ${amount} à ${name}`)}>
        <Zap size={15} aria-hidden /> {t("Charge", "Prélever")}
      </Button>
    );
  }
  return (
    <div role="group" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpen(false))} className="lg-row w-full min-w-0 basis-full rounded-[18px] p-4 text-left">
      <ActionForm action={chargeCard} onSuccess={(r) => r.data?.refused && setOpen(false)} className="flex flex-wrap items-center gap-3 [&>p]:mt-0 [&>p]:w-full [&>p]:text-[15px]">
        <input type="hidden" name="invoiceId" value={invoiceId} />
        <p className="min-w-0 flex-1 basis-[240px] text-[16px]! text-ink">
          <strong className="font-semibold tabular-nums">{amount}</strong> {t("from", "à")} {name}
          <span className="block text-[14px] text-muted">
            {cardName(card, t.lang)}
            {test && t(" · test, no real money", " · test, aucun argent réel")}
          </span>
        </p>
        <span className="flex gap-2">
          <Button type="button" variant="ghost" autoFocus onClick={() => setOpen(false)}>
            {t("Cancel", "Annuler")}
          </Button>
          <SubmitButton pendingText={t("Asking the bank…", "Demande à la banque…")}>{t("Charge now", "Prélever maintenant")}</SubmitButton>
        </span>
      </ActionForm>
    </div>
  );
}

// Asks a client for their card: a notice in their app.
export function AskCard({ clientId, again }: { clientId: string; again: boolean }) {
  const t = useT();
  return (
    <ActionForm action={requestCard} className="flex items-center gap-2 [&>p]:order-first [&>p]:mt-0">
      <input type="hidden" name="clientId" value={clientId} />
      <SubmitButton variant="secondary" pendingText={t("Asking…", "Demande…")}>
        {again ? t("Ask again", "Redemander") : t("Ask for the card", "Demander la carte")}
      </SubmitButton>
    </ActionForm>
  );
}
