"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Textarea } from "@/components/ui";
import { requestWebsite } from "@/app/actions/website";
import { useT } from "@/components/i18n";

export function InterestButton() {
  const [sent, setSent] = useState(false);
  const t = useT();
  if (sent) return <p className="text-[14px] font-medium text-success">{t("Thanks! The studio will reach out about your website.", "Merci! Le studio vous contactera au sujet de votre site web.")}</p>;
  return (
    <ActionForm action={requestWebsite} onSuccess={() => setSent(true)}>
      <input type="hidden" name="kind" value="interest" />
      <SubmitButton pendingText={t("Sending…", "Envoi…")} className="h-11 px-6 text-[15px]">
        {t("I'd like a website", "Je veux un site web")}
      </SubmitButton>
    </ActionForm>
  );
}

export function ChangeRequest() {
  const [open, setOpen] = useState(false);
  const t = useT();
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("Ask for a change", "Demander un changement")}
      </Button>
    );
  return (
    <ActionForm action={requestWebsite} resetOnSuccess onSuccess={() => setOpen(false)} className="flex w-full max-w-lg flex-col gap-2">
      <input type="hidden" name="kind" value="change" />
      <Textarea name="message" rows={3} required maxLength={2000} placeholder={t("What would you like changed on your website?", "Que voulez-vous changer sur votre site web ?")}
        aria-label={t("The change you'd like", "Le changement souhaité")}
      />
      <div className="flex gap-2">
        <SubmitButton pendingText={t("Sending…", "Envoi…")}>{t("Send to the studio", "Envoyer au studio")}</SubmitButton>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("Cancel", "Annuler")}
        </Button>
      </div>
    </ActionForm>
  );
}
