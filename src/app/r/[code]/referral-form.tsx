"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { submitReferral } from "@/app/actions/referrals";
import { useT } from "@/components/i18n";

export function ReferralForm({ code }: { code: string }) {
  const [sent, setSent] = useState(false);
  const t = useT();
  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success text-black">
          <Check size={24} strokeWidth={3} aria-hidden />
        </span>
        <p className="text-[16px] font-semibold text-ink">{t("Thank you! The studio will be in touch very soon.", "Merci ! Le studio vous contactera très bientôt.")}</p>
      </div>
    );
  }
  return (
    <ActionForm action={submitReferral} onSuccess={() => setSent(true)} className="flex flex-col gap-3.5">
      <input type="hidden" name="code" value={code} />
      {/* People never see this field; bots fill it. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <Field label={t("Your name", "Votre nom")}>
        <Input name="name" required maxLength={120} autoComplete="name" />
      </Field>
      <Field label={t("Your business", "Votre entreprise")}>
        <Input name="company" maxLength={160} autoComplete="organization" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Email", "Courriel")}>
          <Input name="email" type="email" maxLength={200} autoComplete="email" />
        </Field>
        <Field label={t("Phone", "Téléphone")}>
          <Input name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </Field>
      </div>
      <Field label={t("What would you like videos for?", "Pour quoi aimeriez-vous des vidéos ?")}>
        <Textarea name="message" rows={3} maxLength={2000} />
      </Field>
      <SubmitButton pendingText={t("Sending…", "Envoi…")} className="h-11 text-[15px]">
        {t("Send to the studio", "Envoyer au studio")}
      </SubmitButton>
    </ActionForm>
  );
}
