"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Select, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { useDesktop } from "@/components/desktop/context";
import { answerHelp, askHelp } from "@/app/actions/help";
import { useT } from "@/components/i18n";

export function AskForm() {
  const t = useT();
  const d = useDesktop();
  // The window that was in front before Help: where the question comes from.
  const from = d.wins.filter((w) => w.appId !== "help").sort((a, b) => b.z - a.z)[0];
  return (
    <ActionForm action={askHelp} resetOnSuccess className="flex flex-col gap-3">
      <input type="hidden" name="page" value={from ? `${from.title} (${from.path})` : ""} />
      <Field label={t("About", "Sujet")}>
        <Select name="topic" defaultValue="question">
          <option value="question">{t("A question", "Une question")}</option>
          <option value="problem">{t("Something doesn't work", "Quelque chose ne fonctionne pas")}</option>
          <option value="idea">{t("An idea", "Une idée")}</option>
          <option value="billing">{t("Billing", "Facturation")}</option>
        </Select>
      </Field>
      <Field label={t("Your message", "Votre message")}>
        <Textarea name="body" rows={4} required maxLength={4000} placeholder={t("Tell us what you need, as you'd say it", "Dites-nous ce dont vous avez besoin, dans vos mots")} />
      </Field>
      <SubmitButton pendingText={t("Sending…", "Envoi…")} className="self-start">
        {t("Send to the studio", "Envoyer au studio")}
      </SubmitButton>
    </ActionForm>
  );
}

export function AnswerForm({ id }: { id: string }) {
  const t = useT();
  return (
    <ActionForm action={answerHelp} resetOnSuccess className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Textarea name="reply" rows={2} maxLength={2000} placeholder={t("Your answer (sent as a notification)", "Votre réponse (envoyée en notification)")} aria-label={t("Your answer", "Votre réponse")} />
      <div className="flex gap-2">
        <SubmitButton size="sm" pendingText={t("Sending…", "Envoi…")}>
          {t("Answer", "Répondre")}
        </SubmitButton>
        <SubmitButton size="sm" variant="ghost" name="close" value="1" pendingText="…">
          {t("Close without answering", "Fermer sans répondre")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
