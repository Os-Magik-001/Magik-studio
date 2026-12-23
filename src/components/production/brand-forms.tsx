"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { quietClass } from "@/components/production/frame";
import { Input } from "@/components/ui";
import { requestTrendResearch } from "@/app/actions/agents";
import { startProductionNow } from "@/app/actions/production";

// The brand page's buttons: start (or run again) the strategist, and the research.

export function StartButton({ clientId, again }: { clientId: string; again?: boolean }) {
  const t = useT();
  return (
    <ActionForm action={startProductionNow}>
      <input type="hidden" name="clientId" value={clientId} />
      <SubmitButton variant={again ? "secondary" : "primary"} className={again ? "h-11 text-[15px]" : "prod-cta"} pendingText={t("Starting…", "Lancement…")}>
        {again ? t("Redo the brand", "Refaire la marque") : t("Start", "Lancer")}
      </SubmitButton>
    </ActionForm>
  );
}

export function ResearchForm({ clientId, hashtags, accounts, main }: { clientId: string; hashtags: string[]; accounts: string[]; main?: boolean }) {
  const t = useT();
  return (
    <ActionForm action={requestTrendResearch} className="flex w-full max-w-[30rem] flex-col gap-4">
      <input type="hidden" name="clientId" value={clientId} />
      <div className="grid gap-3 @min-[40rem]:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
          {t("Hashtags", "Mots-clics")}
          <Input name="hashtags" defaultValue={hashtags.slice(0, 4).join(" ")} placeholder="boulangerie montrealfood" className="h-12 text-[16px]" />
        </label>
        <label className="flex flex-col gap-1.5 text-[14px] font-medium text-ink-2">
          {t("Accounts to study", "Comptes à étudier")}
          <Input name="accounts" defaultValue={accounts.slice(0, 4).join(" ")} placeholder="fournilrosemont" className="h-12 text-[16px]" />
        </label>
      </div>
      <SubmitButton variant={main ? "primary" : "secondary"} className={main ? "prod-cta self-start" : "h-11 self-start text-[15px]"} pendingText={t("Starting…", "Lancement…")}>
        {main ? t("Find what works", "Trouver ce qui marche") : t("Study again", "Étudier de nouveau")}
      </SubmitButton>
    </ActionForm>
  );
}

// What can be done over, folded away until it is wanted.
export function Redo({ clientId, hashtags, accounts }: { clientId: string; hashtags: string[]; accounts: string[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={quietClass}>
        <RotateCcw size={16} aria-hidden /> {t("Redo", "Refaire")}
      </button>
    );
  return (
    <div className="lg flex w-full max-w-[34rem] flex-col gap-5 rounded-[24px] p-5">
      <StartButton clientId={clientId} again />
      <ResearchForm clientId={clientId} hashtags={hashtags} accounts={accounts} />
    </div>
  );
}
